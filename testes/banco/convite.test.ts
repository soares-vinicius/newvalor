import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, expect, inject, it, vi } from "vitest";
import type { ContextoColaborador, ContextoRh } from "../../src/acesso/contexto";
import { obterSessao } from "../../src/acesso/sessao";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { desligarColaborador, refazerEntradaPorConvite } from "../../src/colaboradores/desligar";
import { buscarFicha } from "../../src/colaboradores/ficha";
import { cadastrarColaborador, importarPlanilha } from "../../src/colaboradores/importar";
import { listarColaboradores } from "../../src/colaboradores/listar";
import { buscarDivulgacao, enviarLembrete, mudarConvite } from "../../src/divulgacao/divulgacao";
import { encerrarEntrada } from "../../src/entrada/autenticacao";
import { buscarConvite, entrarPeloConvite, pedirPeloConvite } from "../../src/entrada/convite";
import { cpfDeTeste } from "../apoio/cpf";
import { apagarDados, AURORA, BRISA, criarDados, MARCA, OFERTA } from "./dados";

const depois = vi.hoisted(() => ({ tarefas: [] as Promise<unknown>[] }));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (tarefa: () => Promise<unknown>) => void depois.tarefas.push(tarefa()),
}));

const dono = new pg.Client({ connectionString: inject("urlDono") });
const RH: ContextoRh = { papel: "rh", usuarioId: AURORA.rh, empresaId: AURORA.empresa };
const RH_BRISA: ContextoRh = { papel: "rh", usuarioId: BRISA.rh, empresaId: BRISA.empresa };
const CPF = cpfDeTeste(7001);
const SEM_COOKIE = new Headers();
let pasta: string;
let convite: string;
let email: string;
let numero = 0;

beforeAll(async () => {
  pasta = await mkdtemp(path.join(tmpdir(), "convite-"));
  Object.assign(process.env, {
    BANCO_URL_APP: inject("urlApp"),
    BANCO_URL_ENTRADA: inject("urlEntrada"),
    SITE_URL: "http://localhost:3000",
    ENTRADA_SEGREDO: "segredo-usado-somente-nos-testes-0000",
    CPF_SEGREDO: "segredo-usado-somente-nos-testes-1111",
    EMAIL_PASTA_LOCAL: pasta,
  });
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await rm(path.join(pasta, "caixa.jsonl"), { force: true });
  await mudarConvite(RH, "trocar");
  convite = (await buscarDivulgacao(RH)).endereco.split("/").at(-1)!;
  await cadastrarColaborador(RH, { email: "", cpf: CPF });
  await dono.query("DELETE FROM registro_auditoria");
  email = `lia${++numero}@pessoal.example`; // o limite de tentativas é por e-mail
});
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  await encerrarEntrada();
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
  await rm(pasta, { recursive: true });
});

type Mensagem = { para: string; assunto: string; texto: string };
async function mensagens(): Promise<Mensagem[]> {
  await Promise.all(depois.tarefas);
  const caixa = await readFile(path.join(pasta, "caixa.jsonl"), "utf8").catch(() => "");
  return caixa.split("\n").filter(Boolean).map((linha) => JSON.parse(linha));
}
async function receberCodigo(para = email): Promise<string> {
  expect(await pedirPeloConvite(convite, { cpf: CPF, email: para })).toBe("ok");
  return (await mensagens()).filter((mensagem) => mensagem.para === para).at(-1)!.assunto.match(/\d{6}/)![0];
}
const entrar = (codigo: string, de = email, cpf = CPF) => entrarPeloConvite(convite, { cpf, email: de, codigo }, SEM_COOKIE);
async function entrarDeVez(de = email): Promise<Headers> {
  const { resultado, cookies } = await entrar(await receberCodigo(de), de);
  expect(resultado).toBe("ok");
  return new Headers({ cookie: cookies.map((cookie) => cookie.split(";")[0]).join("; ") });
}
const semEmail = async () => (await listarColaboradores(RH, { situacao: "sem_email" })).pessoas;
const acoes = async () => (await dono.query("SELECT acao FROM registro_auditoria ORDER BY id")).rows.map(({ acao }) => acao);

it("quem foi cadastrado sem e-mail entra com o CPF e um e-mail próprio", async () => {
  expect(await buscarConvite(convite)).toEqual({ id: AURORA.empresa, nome: "Empresa Aurora" });
  const [pessoa] = await semEmail();
  expect(pessoa).toMatchObject({ email: null, desligada: false });

  const cookie = await entrarDeVez();
  expect(await obterSessao(cookie)).toMatchObject({
    papel: "colaborador",
    empresaId: AURORA.empresa,
    colaboradorId: pessoa!.id,
    termosAceitos: false,
  });
  expect(await buscarFicha(RH, pessoa!.id)).toMatchObject({ email, peloConvite: true });
  expect(await semEmail()).toEqual([]);
  expect(await acoes()).toEqual(["colaborador.entrou_pelo_convite"]);
});

it("o RH acha quem não tem e-mail pelo CPF inteiro, e só na própria empresa", async () => {
  expect((await listarColaboradores(RH, { busca: CPF })).total).toBe(1);
  expect((await listarColaboradores(RH, { busca: CPF.slice(0, 6) })).total).toBe(0);
  expect((await listarColaboradores(RH_BRISA, { busca: CPF })).total).toBe(0);
});

it("a planilha aceita e-mail em branco, não duplica e não apaga o e-mail de quem já tem", async () => {
  const outro = cpfDeTeste(7002);
  const planilha = new TextEncoder().encode(`email;cpf\n;${CPF}\n;${outro}\nana@aurora.example;${cpfDeTeste(7003)}\nsem-arroba;${cpfDeTeste(7004)}`);
  expect(await importarPlanilha(RH, planilha)).toMatchObject({
    ok: true,
    resumo: { novas: 2, semEmail: 1, semMudanca: 1, comErro: [{ linha: 5, motivo: "E-mail inválido." }] },
  });
  await importarPlanilha(RH, new TextEncoder().encode(`email;cpf\n;${cpfDeTeste(7003)}`));
  expect((await listarColaboradores(RH, { busca: "ana@aurora" })).total).toBe(1);
  expect(await semEmail()).toHaveLength(2);
});

it("a resposta é igual para CPF fora da lista, desligado ou que já tem acesso, e nenhum código sai", async () => {
  const comAcesso = cpfDeTeste(7005);
  await cadastrarColaborador(RH, { email: "ana@aurora.example", cpf: comAcesso });
  const desligado = cpfDeTeste(7006);
  await cadastrarColaborador(RH, { email: "", cpf: desligado });
  await desligarColaborador(RH, (await listarColaboradores(RH, { busca: desligado })).pessoas[0]!.id);
  for (const cpf of [cpfDeTeste(7999), comAcesso, desligado]) {
    expect(await pedirPeloConvite(convite, { cpf, email })).toBe("ok");
    expect(await mensagens()).toEqual([]);
    expect((await entrar("123456", email, cpf)).resultado).toBe("codigo_invalido");
  }
});

it("e-mail que já tem conta não muda de dono: só o dono dele é avisado", async () => {
  expect(await pedirPeloConvite(convite, { cpf: CPF, email: "pessoa@brisa.example" })).toBe("ok");
  const [mensagem, ...outras] = await mensagens();
  expect(outras).toEqual([]);
  expect(mensagem).toMatchObject({ para: "pessoa@brisa.example", assunto: expect.stringContaining("já tem uma conta") });
  expect(JSON.stringify(mensagem)).not.toMatch(/\d{6}/);
  expect(await semEmail()).toHaveLength(1);
});

it("o código vale uma vez, por 10 minutos, e só para aquele e-mail", async () => {
  const codigo = await receberCodigo();
  expect((await entrar(codigo, `outro.${email}`)).resultado).toBe("codigo_invalido");
  await dono.query("UPDATE entrada_por_convite SET expira_em = expira_em - interval '10 minutes'");
  expect((await entrar(codigo)).resultado).toBe("codigo_invalido");

  const novo = await receberCodigo();
  const respostas = await Promise.all([entrar(novo), entrar(novo)]);
  expect(respostas.map(({ resultado }) => resultado).sort()).toEqual(["codigo_invalido", "ok"]);
});

it("5 erros bloqueiam o e-mail, mesmo com o código certo", async () => {
  const codigo = await receberCodigo();
  const errado = codigo === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i++) expect((await entrar(errado)).resultado).toBe("codigo_invalido");
  expect((await entrar(codigo)).resultado).toBe("bloqueado");
});

it("convite trocado, desligado, de empresa suspensa ou na demonstração não deixa entrar", async () => {
  const codigo = await receberCodigo();
  const invalido = async () => {
    expect((await entrar(codigo)).resultado).toBe("convite_invalido");
    expect(await pedirPeloConvite(convite, { cpf: CPF, email })).toBe("convite_invalido");
  };
  vi.stubEnv("DEMONSTRACAO", "1");
  await invalido();
  vi.unstubAllEnvs();
  await dono.query("UPDATE empresa SET situacao = 'suspensa' WHERE id = $1", [AURORA.empresa]);
  await invalido();
  await dono.query("UPDATE empresa SET situacao = 'ativa' WHERE id = $1", [AURORA.empresa]);
  expect(await mudarConvite(RH, "trocar")).toBe(true);
  await invalido();
  expect(await mudarConvite(RH, "desligar")).toBe(true);
  expect(await mudarConvite(RH, "desligar")).toBe(false);
  expect(await buscarDivulgacao(RH)).toMatchObject({ conviteLigado: false, endereco: "http://localhost:3000/entrar" });
  expect(await mudarConvite(RH, "ligar")).toBe(true);
  expect(await mudarConvite(RH, "ligar")).toBe(false);
  await invalido();
  expect(await acoes()).toEqual(["convite.trocado", "convite.desligado", "convite.ligado"]);
  expect((await buscarDivulgacao(RH_BRISA)).conviteLigado).toBe(true);
});

it("ao refazer a entrada, a conta anterior cai na hora e o que ela usou não aparece para quem entra depois", async () => {
  const cookie = await entrarDeVez();
  const antes = (await obterSessao(cookie)) as ContextoColaborador;
  await dono.query("INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) VALUES ($1, $1, 'Centro', 'Santos', 'x')", [MARCA]);
  await dono.query("INSERT INTO oferta_loja VALUES ($1, $2, $2)", [OFERTA, MARCA]);
  await dono.query(
    `INSERT INTO cupom (empresa_id, colaborador_id, oferta_id, codigo, desconto_percent, expira_em, situacao, usado_em, loja_id, economia_centavos)
     VALUES ($1, $2, $3, 'USADO', 10, now(), 'usado', now(), $4, 100)`,
    [AURORA.empresa, antes.colaboradorId, OFERTA, MARCA],
  );
  await dono.query(
    `INSERT INTO cupom (empresa_id, colaborador_id, oferta_id, codigo, desconto_percent, expira_em, situacao)
     VALUES ($1, $2, $3, 'VENCIDO', 10, now() - interval '1 hour', 'vencido')`,
    [AURORA.empresa, antes.colaboradorId, OFERTA],
  );
  const usos = (contexto: ContextoColaborador) =>
    comContexto(contexto, async (banco) => [
      (await banco.query("SELECT 1 FROM meus_usos()")).rowCount,
      (await banco.query("SELECT 1 FROM cupom")).rowCount,
      (await banco.query("SELECT 1 FROM cupons_a_avaliar()")).rowCount,
    ]);
  expect(await usos(antes)).toEqual([1, 2, 1]);

  expect(await refazerEntradaPorConvite(RH_BRISA, antes.colaboradorId)).toBe(false);
  expect(await refazerEntradaPorConvite(RH, antes.colaboradorId)).toBe(true);
  expect(await refazerEntradaPorConvite(RH, antes.colaboradorId)).toBe(false);
  expect(await obterSessao(cookie)).toBeNull();

  // Nem pelo convite, nem com um e-mail informado pelo RH.
  await cadastrarColaborador(RH, { email: `certa.${email}`, cpf: CPF });
  const { rows } = await dono.query("SELECT usuario_id FROM colaborador WHERE id = $1", [antes.colaboradorId]);
  expect(await usos({ ...antes, usuarioId: rows[0].usuario_id })).toEqual([0, 0, 0]);
});

it("refazer a entrada só vale para quem entrou pelo convite", async () => {
  expect(await refazerEntradaPorConvite(RH, AURORA.colaborador)).toBe(false);
  await expect(
    comContexto({ papel: "colaborador", usuarioId: AURORA.colaborador, empresaId: AURORA.empresa, colaboradorId: AURORA.colaborador, termosAceitos: true }, (banco) =>
      banco.query("SELECT refazer_entrada_por_convite($1)", [AURORA.colaborador]),
    ),
  ).rejects.toThrow("somente_rh");
});

it("o lembrete vai só para quem não ativou, uma vez por semana, sem dizer ao RH quantos foram", async () => {
  await cadastrarColaborador(RH, { email: "ana@aurora.example", cpf: cpfDeTeste(7010) });
  await cadastrarColaborador(RH_BRISA, { email: "bia@brisa.example", cpf: cpfDeTeste(7011) });
  const respostas = await Promise.all([enviarLembrete(RH), enviarLembrete(RH)]);
  expect(respostas.sort()).toEqual([false, true]);
  // pessoa@aurora.example já ativou, e uma pessoa está sem e-mail.
  expect((await mensagens()).map(({ para }) => para)).toEqual(["ana@aurora.example"]);
  expect((await buscarDivulgacao(RH)).proximoLembrete).toBeInstanceOf(Date);
  await dono.query("UPDATE divulgacao SET lembrete_em = now() - interval '7 days'");
  expect(await enviarLembrete(RH)).toBe(true);
});

it("a entrada não lê as tabelas do convite, e o funcionário não vê o endereço", async () => {
  const entrada = new pg.Client({ connectionString: inject("urlEntrada") });
  await entrada.connect();
  for (const tabela of ["divulgacao", "entrada_por_convite"]) {
    await expect(entrada.query(`SELECT 1 FROM ${tabela}`)).rejects.toMatchObject({ code: "42501" });
  }
  await entrada.end();
  const pessoa = { papel: "colaborador", usuarioId: AURORA.colaborador, empresaId: AURORA.empresa, colaboradorId: AURORA.colaborador, termosAceitos: true } as const;
  expect((await comContexto(pessoa, (banco) => banco.query("SELECT * FROM divulgacao"))).rows).toEqual([]);
});
