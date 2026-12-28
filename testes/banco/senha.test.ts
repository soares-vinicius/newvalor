import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it, vi } from "vitest";
import { primeiroAcesso } from "../../banco/primeiro-acesso.mjs";
import type { ContextoRh } from "../../src/acesso/contexto";
import { obterSessao } from "../../src/acesso/sessao";
import { encerrarBanco } from "../../src/banco/conexao";
import { cadastrarColaborador, importarPlanilha } from "../../src/colaboradores/importar";
import { encerrarEntrada } from "../../src/entrada/autenticacao";
import { conferirSenhaNova, contaDoLink, criarSenhaDeFamiliar, criarSenhaPeloConvite, entrarComSenha, usarLink } from "../../src/entrada/senha";
import { criarLinkDeAcesso } from "../../src/equipe/link";
import { ADMIN, apagarDados } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const SEM_COOKIE = new Headers();
const SENHA = "girassol azul 7";
const CONVITE = "0123456789abcdef0123";
const CNPJ = "11222333000181";
let rh: ContextoRh;
let outroRh: ContextoRh;

beforeAll(async () => {
  Object.assign(process.env, {
    BANCO_URL_ENTRADA: inject("urlEntrada"),
    BANCO_URL_APP: inject("urlApp"),
    BANCO_URL_ADMIN: inject("urlAdmin"),
    SITE_URL: "http://localhost:3000",
    ENTRADA_SEGREDO: "segredo-usado-somente-nos-testes-0000",
    CPF_SEGREDO: "segredo-usado-somente-nos-testes-1111",
    ENTRADA_POR_SENHA: "1",
  });
  await dono.connect();
});

beforeEach(async () => {
  await apagarDados(dono);
  await dono.query("TRUNCATE tentativa_entrada");
  rh = await criarEmpresa("Empresa Aurora", CNPJ, "rh@aurora.example", CONVITE);
  outroRh = await criarEmpresa("Empresa Brisa", "TESTEBRISA0100", "rh@brisa.example", "f".repeat(20));
});

afterAll(async () => {
  delete process.env.ENTRADA_POR_SENHA;
  await encerrarEntrada();
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

async function criarEmpresa(nome: string, cnpj: string, email: string, convite: string): Promise<ContextoRh> {
  const { rows } = await dono.query<{ empresa: string; usuario: string }>(
    `WITH e AS (INSERT INTO empresa (nome, cnpj) VALUES ($1, $2) RETURNING id),
          d AS (INSERT INTO divulgacao (empresa_id, convite) SELECT id, $4 FROM e)
     INSERT INTO usuario (email, papel, empresa_id) SELECT $3, 'rh', id FROM e RETURNING id AS usuario, empresa_id AS empresa`,
    [nome, cnpj, email, convite],
  );
  return { papel: "rh", usuarioId: rows[0]!.usuario, empresaId: rows[0]!.empresa };
}

const entrar = async (quem: string, senha = SENHA) => (await entrarComSenha(quem, senha, SEM_COOKIE)).resultado;
const criar = async (documento: string, email: string, { convite = CONVITE, senha = SENHA } = {}) =>
  (await criarSenhaPeloConvite(convite, { documento, email, senha, repetida: senha }, SEM_COOKIE)).resultado;
const cookieDe = (cookies: string[]) => new Headers({ cookie: cookies.map((linha) => linha.split(";")[0]).join("; ") });
const codigoDo = (link: string | null) => new URL(link!).pathname.split("/").at(-1)!;

describe("primeiro acesso pelo convite", () => {
  it("cria a senha e depois entra com CPF, matrícula ou e-mail", async () => {
    // Uma sequência qualquer, sem os dígitos de um CPF de verdade.
    expect(await cadastrarColaborador(rh, { email: "", cpf: "123456", matricula: "a-0042" })).toMatchObject({ ok: true });
    const { resultado, cookies } = await criarSenhaPeloConvite(
      CONVITE,
      { documento: "123456", email: "Bia@pessoal.example", senha: SENHA, repetida: SENHA },
      SEM_COOKIE,
    );
    expect(resultado).toBe("ok");
    expect(await obterSessao(cookieDe(cookies))).toMatchObject({ papel: "colaborador", empresaId: rh.empresaId });
    for (const quem of ["123456", "000.001.234-56", "A-0042", " a-0042 ", "bia@pessoal.example"]) expect(await entrar(quem)).toBe("ok");
    expect(await entrar("123456", "girassol azul 8")).toBe("nao_confere");
  });

  it("aceita a matrícula no lugar do CPF", async () => {
    await cadastrarColaborador(rh, { email: "", cpf: "777", matricula: "0009" });
    expect(await criar("9", "caio@pessoal.example")).toBe("ok");
    expect(await entrar("0009")).toBe("ok");
  });

  it("quem a empresa cadastrou com e-mail precisa usar o mesmo", async () => {
    await cadastrarColaborador(rh, { email: "davi@aurora.example", cpf: "555" });
    expect(await criar("555", "outro@pessoal.example")).toBe("nao_confere");
    expect(await criar("555", "davi@aurora.example")).toBe("ok");
  });

  it("o convite não troca a senha de quem já criou uma", async () => {
    await cadastrarColaborador(rh, { email: "", cpf: "555" });
    expect(await criar("555", "eva@pessoal.example")).toBe("ok");
    expect(await criar("555", "eva@pessoal.example", { senha: "outra senha 99" })).toBe("nao_confere");
    expect(await criar("555", "invasor@pessoal.example")).toBe("nao_confere");
    expect(await entrar("555")).toBe("ok");
  });

  it("o convite não cria senha para quem já usa a conta por outro caminho", async () => {
    await cadastrarColaborador(rh, { email: "fia@aurora.example", cpf: "556" });
    await dono.query("UPDATE colaborador SET situacao = 'ativo', termos_aceitos_em = now(), termos_versao = 'x'");
    expect(await criar("556", "fia@aurora.example")).toBe("nao_confere");
  });

  it("dois envios simultâneos criam uma conta só", async () => {
    await cadastrarColaborador(rh, { email: "", cpf: "555" });
    const respostas = await Promise.all([criar("555", "um@pessoal.example"), criar("555", "dois@pessoal.example")]);
    expect(respostas.sort()).toEqual(["nao_confere", "ok"]);
  });

  it("não serve para pessoa de outra empresa, fora da lista ou desligada", async () => {
    await cadastrarColaborador(outroRh, { email: "", cpf: "555", matricula: "88" });
    expect(await criar("555", "g@pessoal.example")).toBe("nao_confere");
    expect(await criar("88", "g@pessoal.example")).toBe("nao_confere");
    await cadastrarColaborador(rh, { email: "", cpf: "557" });
    await dono.query("UPDATE colaborador SET situacao = 'desligado'");
    expect(await criar("557", "g@pessoal.example")).toBe("nao_confere");
  });

  it("na dúvida entre o CPF de uma pessoa e a matrícula de outra, ninguém entra", async () => {
    await cadastrarColaborador(rh, { email: "", cpf: "321" });
    await cadastrarColaborador(rh, { email: "", cpf: "999", matricula: "321" });
    expect(await criar("321", "h@pessoal.example")).toBe("nao_confere");
  });

  it("muitos erros param o convite da empresa por 15 minutos", async () => {
    await criar("1", "i@pessoal.example");
    await dono.query("UPDATE tentativa_entrada SET erros = 99");
    expect(await criar("2", "i@pessoal.example")).toBe("nao_confere");
    expect(await criar("3", "i@pessoal.example")).toBe("bloqueado");
  });
});

describe("entrada", () => {
  it("a mesma matrícula em duas empresas: a senha decide", async () => {
    await cadastrarColaborador(rh, { email: "", cpf: "1", matricula: "1001" });
    await cadastrarColaborador(outroRh, { email: "", cpf: "2", matricula: "1001" });
    await criar("1", "j@pessoal.example");
    await criar("2", "k@pessoal.example", { convite: "f".repeat(20), senha: "montanha verde 3" });
    const { cookies } = await entrarComSenha("1001", "montanha verde 3", SEM_COOKIE);
    expect(await obterSessao(cookieDe(cookies))).toMatchObject({ empresaId: outroRh.empresaId });
    // Se até a senha for igual, só o CPF ou o e-mail diz quem é.
    await dono.query("UPDATE senha SET resumo = (SELECT resumo FROM senha LIMIT 1)");
    expect([await entrar("1001"), await entrar("1001", "montanha verde 3")]).toContain("mais_de_uma");
  });

  it("5 erros bloqueiam, e a resposta não diz se a conta existe", async () => {
    await cadastrarColaborador(rh, { email: "", cpf: "555" });
    await criar("555", "l@pessoal.example");
    for (const quem of ["555", "98765"]) {
      for (let i = 0; i < 5; i++) expect(await entrar(quem, "senha errada 1")).toBe("nao_confere");
      expect(await entrar(quem)).toBe("bloqueado");
    }
  });

  it("pessoa desligada perde a sessão na hora e não entra mais", async () => {
    await cadastrarColaborador(rh, { email: "", cpf: "555" });
    await criar("555", "m@pessoal.example");
    const { cookies } = await entrarComSenha("555", SENHA, SEM_COOKIE);
    await dono.query("UPDATE colaborador SET situacao = 'desligado'");
    expect(await obterSessao(cookieDe(cookies))).toBeNull();
    expect(await entrar("555")).toBe("nao_confere");
  });

  it("fica fechada sem a variável e na demonstração", async () => {
    await cadastrarColaborador(rh, { email: "", cpf: "555" });
    await criar("555", "n@pessoal.example");
    vi.stubEnv("DEMONSTRACAO", "1");
    expect(await entrar("555")).toBe("nao_confere");
    vi.unstubAllEnvs();
    vi.stubEnv("ENTRADA_POR_SENHA", "");
    expect(await entrar("555")).toBe("nao_confere");
    expect(await criar("555", "n@pessoal.example")).toBe("convite_invalido");
    vi.unstubAllEnvs();
    expect(await entrar("555")).toBe("ok");
  });
});

describe("link de acesso", () => {
  it("RH cria a senha pelo link e entra com o CNPJ; o link vale uma vez", async () => {
    const codigo = codigoDo(await criarLinkDeAcesso(ADMIN, "rh@aurora.example"));
    expect(await contaDoLink(codigo)).toBe("rh@aurora.example");
    const usos = await Promise.all([1, 2].map(() => usarLink(codigo, { senha: SENHA, repetida: SENHA }, SEM_COOKIE)));
    expect(usos.map(({ resultado }) => resultado).sort()).toEqual(["link_invalido", "ok"]);
    const { cookies } = await entrarComSenha("11.222.333/0001-81", SENHA, SEM_COOKIE);
    expect(await obterSessao(cookieDe(cookies))).toMatchObject({ papel: "rh", empresaId: rh.empresaId });
  });

  it("a senha nova derruba as sessões e a senha antiga", async () => {
    await cadastrarColaborador(rh, { email: "", cpf: "555" });
    await criar("555", "o@pessoal.example");
    const { cookies } = await entrarComSenha("555", SENHA, SEM_COOKIE);
    const codigo = codigoDo(await criarLinkDeAcesso(ADMIN, "o@pessoal.example"));
    expect(await obterSessao(cookieDe(cookies))).not.toBeNull();
    await usarLink(codigo, { senha: "montanha verde 3", repetida: "montanha verde 3" }, SEM_COOKIE);
    expect(await obterSessao(cookieDe(cookies))).toBeNull();
    expect(await entrar("555")).toBe("nao_confere");
    expect(await entrar("555", "montanha verde 3")).toBe("ok");
  });

  it("vence em 7 dias, e um link novo anula o anterior", async () => {
    const antigo = codigoDo(await criarLinkDeAcesso(ADMIN, "rh@aurora.example"));
    const novo = codigoDo(await criarLinkDeAcesso(ADMIN, "rh@aurora.example"));
    expect(await contaDoLink(antigo)).toBeNull();
    expect(await contaDoLink(novo)).not.toBeNull();
    await dono.query("UPDATE link_de_acesso SET expira_em = expira_em - interval '7 days'");
    expect(await contaDoLink(novo)).toBeNull();
    expect(await criarLinkDeAcesso(ADMIN, "ninguem@aurora.example")).toBeNull();
  });

  it("o RH não cria link nem lê senhas: entraria na conta do funcionário", async () => {
    for (const url of [inject("urlApp"), inject("urlParceiro"), inject("urlLoja"), inject("urlEntrada")]) {
      const banco = new pg.Client({ connectionString: url });
      await banco.connect();
      await expect(banco.query("SELECT criar_link_de_acesso('rh@aurora.example', sha256('x'))")).rejects.toMatchObject({ code: "42501" });
      for (const tabela of ["senha", "link_de_acesso"]) {
        await expect(banco.query(`SELECT 1 FROM ${tabela}`)).rejects.toMatchObject({ code: "42501" });
      }
      await banco.end();
    }
  });

  it("o comando da primeira conta cria um Admin que entra", async () => {
    const link = await primeiroAcesso(inject("urlDono"), "http://localhost:3000", "Dona@equipe.example");
    const { cookies } = await usarLink(codigoDo(link), { senha: SENHA, repetida: SENHA }, SEM_COOKIE);
    expect(await obterSessao(cookieDe(cookies))).toMatchObject({ papel: "admin" });
    await expect(primeiroAcesso(inject("urlDono"), "http://localhost:3000", "rh@aurora.example")).rejects.toThrow("outro perfil");
  });
});

it("familiar cria a senha com o convite dele, uma vez só", async () => {
  await cadastrarColaborador(rh, { email: "", cpf: "555" });
  await criar("555", "p@pessoal.example");
  await dono.query("UPDATE colaborador SET situacao = 'ativo', termos_aceitos_em = now(), termos_versao = 'x'");
  const codigo = "a".repeat(20);
  await dono.query(
    `INSERT INTO convite_familiar (titular_id, empresa_id, apelido, codigo, expira_em)
     SELECT id, empresa_id, 'Irmã', $1, now() + interval '7 days' FROM colaborador`,
    [codigo],
  );
  const pedido = { documento: "888", email: "irma@pessoal.example", senha: SENHA, repetida: SENHA };
  expect((await criarSenhaDeFamiliar(codigo, pedido, SEM_COOKIE)).resultado).toBe("ok");
  expect((await criarSenhaDeFamiliar(codigo, pedido, SEM_COOKIE)).resultado).toBe("convite_invalido");
  expect(await entrar("888")).toBe("ok");
});

describe("matrícula", () => {
  const planilha = (...linhas: string[]) => importarPlanilha(rh, new TextEncoder().encode(["email;cpf;Matrícula", ...linhas].join("\n")));

  it("entra pela planilha, muda sozinha e não repete na empresa", async () => {
    expect(await planilha(";10;007", ";20;8")).toMatchObject({ ok: true, resumo: { novas: 2, matriculas: 2, colunasIgnoradas: 0 } });
    expect(await planilha(";10;9", ";20;", ";30;8", ";40;9", ";50;@")).toMatchObject({
      ok: true,
      resumo: {
        semMudanca: 2,
        matriculas: 1,
        comErro: [
          { linha: 4, motivo: "Esta matrícula já é de outra pessoa da empresa." },
          { linha: 5, motivo: "Repete a matrícula da linha 2." },
          { linha: 6, motivo: "Matrícula inválida." },
        ],
      },
    });
    const { rows } = await dono.query("SELECT matricula FROM colaborador ORDER BY matricula");
    expect(rows.map(({ matricula }) => matricula)).toEqual(["8", "9"]);
    expect(await cadastrarColaborador(rh, { email: "", cpf: "60", matricula: "8" })).toMatchObject({ ok: false });
    expect(await cadastrarColaborador(outroRh, { email: "", cpf: "60", matricula: "8" })).toMatchObject({ ok: true });
  });
});

it.each([
  ["curta1", "senha_curta"],
  ["aaaaaaaa", "senha_facil"],
  ["12345678", "senha_facil"],
  ["senha123", "senha_facil"],
  ["000.001.234-56", "senha_facil"],
  [SENHA, null],
])("senha nova %s: %s", (senha, esperado) => {
  expect(conferirSenhaNova(senha, senha, ["00000123456"])).toBe(esperado);
});

it("o banco não guarda a senha nem o número digitado", async () => {
  await cadastrarColaborador(rh, { email: "", cpf: "73519284" });
  await criar("73519284", "q@pessoal.example");
  const { rows } = await dono.query(
    "SELECT string_agg(l, ' ') AS tudo FROM (SELECT s::text AS l FROM senha s UNION ALL SELECT c::text FROM colaborador c UNION ALL SELECT r::text FROM registro_auditoria r) x",
  );
  for (const proibido of [SENHA, "73519284"]) expect(rows[0].tudo).not.toContain(proibido);
});
