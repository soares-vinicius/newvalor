import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, expect, inject, it, vi } from "vitest";
import { obterSessao } from "../../src/acesso/sessao";
import { GET } from "../../src/app/api/login-da-empresa/route";
import { encerrarBanco } from "../../src/banco/conexao";
import { encerrarEntrada } from "../../src/entrada/autenticacao";
import { pedirCodigo } from "../../src/entrada/entrar";
import { buscarLogin, desligarLogin, salvarLogin, type DadosDoLogin } from "../../src/login-da-empresa/configurar";
import { COOKIE_DO_LOGIN, comecarLogin, emailDoToken } from "../../src/login-da-empresa/entrar";
import { ProvedorDeTeste } from "../apoio/provedor";
import { ADMIN, apagarDados, AURORA, BRISA, criarDados, MARCA } from "./dados";

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (tarefa: () => Promise<unknown>) => void tarefa(),
}));

const dono = new pg.Client({ connectionString: inject("urlDono") });
const PESSOA = "pessoa@aurora.example";
let pasta: string;
let provedor: ProvedorDeTeste;
let dados: DadosDoLogin;

beforeAll(async () => {
  pasta = await mkdtemp(path.join(tmpdir(), "login-"));
  Object.assign(process.env, {
    BANCO_URL_APP: inject("urlApp"),
    BANCO_URL_ADMIN: inject("urlAdmin"),
    BANCO_URL_ENTRADA: inject("urlEntrada"),
    SITE_URL: "http://localhost:3000",
    ENTRADA_SEGREDO: "segredo-usado-somente-nos-testes-0000",
    EMAIL_PASTA_LOCAL: pasta,
  });
  await dono.connect();
});
beforeEach(async () => {
  provedor = await new ProvedorDeTeste().abrir();
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("DELETE FROM login_da_empresa");
  await dono.query("DELETE FROM registro_auditoria");
  dados = { emissor: provedor.emissor, cliente: ProvedorDeTeste.CLIENTE, segredo: ProvedorDeTeste.SEGREDO, dominios: "aurora.example" };
  expect(await salvarLogin(ADMIN, AURORA.empresa, dados, false)).toEqual({ ok: true });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await provedor.fechar();
});
afterAll(async () => {
  await encerrarEntrada();
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
  await rm(pasta, { recursive: true });
});

async function comecar(email = PESSOA) {
  const comeco = await comecarLogin(email, "");
  if (!comeco.ok) throw new Error(comeco.motivo);
  return comeco;
}
const voltar = (endereco: string, cookie?: string) =>
  GET(new NextRequest(endereco, { headers: cookie ? { cookie: `${COOKIE_DO_LOGIN}=${cookie}` } : {} }));
async function entrar(email = PESSOA) {
  const { destino, cookie } = await comecar(email);
  return voltar(provedor.autorizar(destino), cookie);
}
const destinoDe = (resposta: Response) => resposta.headers.get("location")!.replace("http://localhost:3000", "");
const sessaoDe = (resposta: Response) =>
  obterSessao(new Headers({ cookie: resposta.headers.getSetCookie().map((cookie) => cookie.split(";")[0]).join("; ") }));

it("quem o RH cadastrou entra pelo login da empresa, funcionário ou RH", async () => {
  const resposta = await entrar();
  expect([resposta.status, destinoDe(resposta)]).toEqual([303, "/inicio"]);
  expect(await sessaoDe(resposta)).toMatchObject({ papel: "colaborador", empresaId: AURORA.empresa });
  expect(await sessaoDe(await entrar("rh@aurora.example"))).toMatchObject({ papel: "rh", empresaId: AURORA.empresa });
});

it("o pedido leva PKCE e só o e-mail, e o cookie não mostra nada", async () => {
  const { destino, cookie, opcoes } = await comecar();
  const pedido = Object.fromEntries(new URL(destino).searchParams);
  expect(pedido).toMatchObject({ scope: "openid email", code_challenge_method: "S256", login_hint: PESSOA, redirect_uri: "http://localhost:3000/api/login-da-empresa" });
  expect(opcoes).toMatchObject({ httpOnly: true, sameSite: "lax" });
  expect(Buffer.from(cookie, "base64url").toString("latin1")).not.toContain("aurora");
});

it("aceita serviço que só recebe o segredo no corpo", async () => {
  await provedor.fechar();
  provedor = new ProvedorDeTeste();
  provedor.metodos = ["client_secret_post"];
  await provedor.abrir();
  expect(await salvarLogin(ADMIN, AURORA.empresa, { ...dados, emissor: provedor.emissor }, false)).toEqual({ ok: true });
  expect(destinoDe(await entrar())).toBe("/inicio");
});

it("e-mail que o RH não cadastrou, desligado, de outra empresa ou de Parceiro não abre conta", async () => {
  const semCadastro = async (email: string) => {
    provedor.email = email;
    const resposta = await entrar();
    expect([destinoDe(resposta), await sessaoDe(resposta)], email).toEqual(["/entrar?empresa=sem-cadastro", null]);
  };
  await semCadastro("nova@aurora.example");
  // O login da Aurora não abre conta da Brisa, mesmo afirmando o e-mail dela.
  await semCadastro("pessoa@brisa.example");
  await semCadastro("rh@brisa.example");
  await dono.query("INSERT INTO usuario (email, papel, marca_id) VALUES ('loja@aurora.example', 'parceiro', $1)", [MARCA]);
  await dono.query("INSERT INTO usuario (email, papel) VALUES ('equipe@aurora.example', 'admin')");
  await dono.query("INSERT INTO usuario (email, papel, empresa_id) VALUES ('grupo@aurora.example', 'rh', $1)", [BRISA.empresa]);
  for (const email of ["loja@aurora.example", "equipe@aurora.example", "grupo@aurora.example"]) await semCadastro(email);
  // Pessoa da própria empresa, com e-mail pessoal: a empresa não responde por ele.
  await dono.query("INSERT INTO usuario (email, papel, empresa_id) VALUES ('rh@pessoal.example', 'rh', $1)", [AURORA.empresa]);
  await semCadastro("rh@pessoal.example");
  // Familiar com e-mail do domínio: a empresa não sabe dele e não abre a conta dele.
  await dono.query(
    `WITH u AS (INSERT INTO usuario (email, papel, empresa_id) VALUES ('familiar@aurora.example', 'colaborador', $1) RETURNING id, email, empresa_id)
     INSERT INTO colaborador (empresa_id, titular_id, usuario_id, email, cpf_hmac) SELECT empresa_id, $2, id, email, '\\x99' FROM u`,
    [AURORA.empresa, AURORA.colaborador],
  );
  await semCadastro("familiar@aurora.example");
  await dono.query("UPDATE colaborador SET situacao = 'desligado' WHERE id = $1", [AURORA.colaborador]);
  await semCadastro(PESSOA);
});

it.each<[string, Record<string, unknown>]>([
  ["de outro emissor", { iss: "https://outro.example" }],
  ["para outro site", { aud: "outro" }],
  ["pedido por outro site", { aud: [ProvedorDeTeste.CLIENTE, "outro"], azp: "outro" }],
  ["vencido", { exp: 1000 }],
  ["de outra tentativa", { nonce: "outro" }],
  ["sem nonce", { nonce: undefined }],
  ["com e-mail não confirmado", { email_verified: false }],
  ["com domínio não confirmado", { xms_edov: 0 }],
  ["sem e-mail", { email: undefined }],
])("recusa token %s", async (_, mudanca) => {
  provedor.dados = mudanca;
  const resposta = await entrar();
  expect(provedor.trocas).toBe(1);
  expect([destinoDe(resposta), await sessaoDe(resposta)]).toEqual(["/entrar?empresa=nao-concluido", null]);
});

it("recusa token assinado por outra chave", async () => {
  provedor.assinarComOutraChave = true;
  expect(destinoDe(await entrar())).toBe("/entrar?empresa=nao-concluido");
});

it("recusa volta sem cookie, de outro navegador, com outro estado, cancelada, repetida ou depois de desligar", async () => {
  const naoConcluiu = async (endereco: string, cookie?: string) =>
    expect(destinoDe(await voltar(endereco, cookie))).toBe("/entrar?empresa=nao-concluido");
  const { destino, cookie } = await comecar();
  const volta = provedor.autorizar(destino);
  await naoConcluiu(volta);
  await naoConcluiu(volta, "lixo");
  await naoConcluiu(volta, (await comecar()).cookie);
  await naoConcluiu("http://localhost:3000/api/login-da-empresa?error=access_denied", cookie);
  await naoConcluiu(`${volta}&iss=https://outro.example`, cookie);
  expect(provedor.trocas).toBe(0);
  expect(destinoDe(await voltar(volta, cookie))).toBe("/inicio");
  await naoConcluiu(volta, cookie);
  const outra = await comecar();
  expect(await desligarLogin(ADMIN, AURORA.empresa)).toBe(true);
  await naoConcluiu(provedor.autorizar(outra.destino), outra.cookie);
});

it("o código por e-mail continua, a não ser que a empresa exija o login dela", async () => {
  await dono.query("INSERT INTO usuario (email, papel, marca_id) VALUES ('loja@aurora.example', 'parceiro', $1)", [MARCA]);
  expect(await pedirCodigo(PESSOA, new Headers())).toBe("ok");
  expect(await salvarLogin(ADMIN, AURORA.empresa, { ...dados, segredo: "" }, true)).toEqual({ ok: true });
  expect(await pedirCodigo(PESSOA, new Headers())).toBe("use_o_login_da_empresa");
  // Igual para quem não existe: a resposta não diz quem trabalha lá.
  expect(await pedirCodigo("ninguem@aurora.example", new Headers())).toBe("use_o_login_da_empresa");
  expect(await pedirCodigo("loja@aurora.example", new Headers())).toBe("ok");
  expect(await pedirCodigo("pessoa@brisa.example", new Headers())).toBe("ok");
  expect(destinoDe(await entrar())).toBe("/inicio"); // o segredo guardado continua servindo
});

it("a empresa suspensa e a demonstração não usam o login", async () => {
  vi.stubEnv("DEMONSTRACAO", "1");
  expect(await comecarLogin(PESSOA, "")).toEqual({ ok: false, motivo: "sem_login" });
  expect(await salvarLogin(ADMIN, AURORA.empresa, dados, false)).toEqual({ ok: false, motivo: "demonstracao" });
  vi.unstubAllEnvs();
  await dono.query("UPDATE empresa SET situacao = 'suspensa' WHERE id = $1", [AURORA.empresa]);
  expect(await comecarLogin(PESSOA, "")).toEqual({ ok: false, motivo: "sem_login" });
});

it("a equipe só salva o que confere, e o segredo não volta nem vai para outro serviço", async () => {
  const salvar = (mudanca: Partial<DadosDoLogin>, empresa = AURORA.empresa) => salvarLogin(ADMIN, empresa, { ...dados, ...mudanca }, false);
  expect(await salvar({ emissor: "http://localhost:1/x", cliente: " ", dominios: "sem ponto" })).toEqual({
    ok: false,
    erros: { emissor: "invalido", cliente: "invalido", segredo: undefined, dominios: "invalido" },
  });
  expect(await salvar({ dominios: "aurora.example, Gmail.com" })).toEqual({ ok: false, erros: { dominios: "aberto" } });
  expect(await salvar({ cliente: "outro", segredo: "" })).toEqual({ ok: false, erros: { segredo: "faltando" } });
  expect(await salvar({}, BRISA.empresa)).toEqual({ ok: false, erros: { dominios: "repetido" } });
  expect(await salvar({}, "inexistente")).toEqual({ ok: false, motivo: "inexistente" });
  expect(await salvar({ dominios: "@Aurora.example; aurora.com.br" })).toEqual({ ok: true });
  expect(await buscarLogin(ADMIN, AURORA.empresa)).toEqual({
    emissor: provedor.emissor,
    cliente: ProvedorDeTeste.CLIENTE,
    dominios: "aurora.com.br, aurora.example",
    obrigatorio: false,
  });
  const { rows } = await dono.query("SELECT segredo_cifrado FROM login_da_empresa");
  expect(rows[0].segredo_cifrado.toString("latin1")).not.toContain("segredo-ficticio");
  expect((await dono.query("SELECT ator, acao FROM registro_auditoria WHERE acao LIKE 'login%'")).rows.at(-1)).toEqual({ ator: `admin:${ADMIN.usuarioId}`, acao: "login.ligado" });
});

it("fora do computador de desenvolvimento, só fala com endereço https", async () => {
  vi.stubEnv("SITE_URL", "https://clube.example");
  await provedor.fechar();
  await provedor.abrir(); // outra porta: a resposta anterior fica lembrada
  expect(await salvarLogin(ADMIN, AURORA.empresa, { ...dados, emissor: provedor.emissor }, false)).toEqual({ ok: false, erros: { emissor: "invalido" } });
});

it("no Google, a conta precisa ser da empresa", () => {
  const google = "https://accounts.google.com";
  const conta = { email: "Ana@aurora.example", email_verified: true };
  expect(emailDoToken({ ...conta, hd: "aurora.example" }, google)).toBe("ana@aurora.example");
  expect(emailDoToken(conta, google)).toBeNull();
  expect(emailDoToken({ ...conta, hd: "outra.example" }, google)).toBeNull();
});

it("nenhuma falha escreve o e-mail da pessoa no registro", async () => {
  provedor.dados = { aud: "outro" };
  await entrar();
  expect(vi.mocked(console.error).mock.calls.length).toBeGreaterThan(0);
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("aurora");
  expect(await readFile(path.join(pasta, "caixa.jsonl"), "utf8").catch(() => "")).not.toContain("empresa=");
});
