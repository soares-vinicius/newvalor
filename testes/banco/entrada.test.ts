import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it, vi } from "vitest";
import { obterSessao } from "../../src/acesso/sessao";
import { encerrarEntrada, obterAutenticacao } from "../../src/entrada/autenticacao";
import { entrarComCodigo, pedirCodigo } from "../../src/entrada/entrar";

const depois = vi.hoisted(() => ({ tarefas: [] as Promise<unknown>[] }));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (tarefa: () => Promise<unknown>) => void depois.tarefas.push(tarefa()),
}));

const dono = new pg.Client({ connectionString: inject("urlDono") });
const SEM_COOKIE = new Headers();
let pasta: string;
let numero = 0;
let empresa: string;
let email: string;

beforeAll(async () => {
  pasta = await mkdtemp(path.join(tmpdir(), "emails-"));
  process.env.BANCO_URL_ENTRADA = inject("urlEntrada");
  process.env.SITE_URL = "http://localhost:3000";
  process.env.ENTRADA_SEGREDO = "segredo-usado-somente-nos-testes-0000";
  process.env.EMAIL_PASTA_LOCAL = pasta;
  await dono.connect();
  empresa = (await dono.query("INSERT INTO empresa (nome) VALUES ('Empresa Cedro') RETURNING id")).rows[0].id;
});

afterAll(async () => {
  await encerrarEntrada();
  await dono.query("DELETE FROM colaborador WHERE empresa_id = $1", [empresa]);
  await dono.query("DELETE FROM usuario WHERE empresa_id = $1", [empresa]);
  await dono.query("DELETE FROM registro_auditoria WHERE empresa_id = $1", [empresa]);
  await dono.query("DELETE FROM empresa WHERE id = $1", [empresa]);
  await dono.end();
  await rm(pasta, { recursive: true });
});

beforeEach(async () => {
  email = `pessoa${++numero}@cedro.example`;
  await dono.query(
    `WITH u AS (INSERT INTO usuario (email, papel, empresa_id) VALUES ($1, 'colaborador', $2) RETURNING *)
     INSERT INTO colaborador (empresa_id, usuario_id, email, cpf_hmac) SELECT empresa_id, id, email, $3 FROM u`,
    [email, empresa, Buffer.from([numero])],
  );
});

async function codigosDe(para: string): Promise<string[]> {
  await Promise.all(depois.tarefas);
  const caixa = await readFile(path.join(pasta, "caixa.jsonl"), "utf8").catch(() => "");
  return caixa
    .split("\n")
    .filter(Boolean)
    .map((linha) => JSON.parse(linha) as { para: string; assunto: string })
    .filter((mensagem) => mensagem.para === para)
    .map((mensagem) => mensagem.assunto.match(/\d{6}/)![0]);
}
async function receberCodigo(): Promise<string> {
  expect(await pedirCodigo(email, SEM_COOKIE)).toBe("ok");
  return (await codigosDe(email)).at(-1)!;
}
const errado = (codigo: string) => (codigo === "000000" ? "111111" : "000000");
const resultado = async (codigo: string, de = email) => (await entrarComCodigo(de, codigo, SEM_COOKIE)).resultado;
async function entrar(): Promise<Headers> {
  const { cookies } = await entrarComCodigo(email, await receberCodigo(), SEM_COOKIE);
  return new Headers({ cookie: cookies.map((cookie) => cookie.split(";")[0]).join("; ") });
}

describe("código por e-mail", () => {
  it("deixa entrar e identifica a empresa da pessoa", async () => {
    expect(await obterSessao(await entrar())).toMatchObject({ papel: "colaborador", empresaId: empresa });
    expect(await obterSessao(SEM_COOKIE)).toBeNull();
  });

  it("aceita e-mail com maiúsculas e espaços, e código com espaço", async () => {
    const codigo = await receberCodigo();
    expect(await resultado(`${codigo.slice(0, 3)} ${codigo.slice(3)}`, ` ${email.toUpperCase()} `)).toBe("ok");
  });

  it("vale uma só vez, mesmo com dois envios simultâneos", async () => {
    const codigo = await receberCodigo();
    const respostas = await Promise.all([resultado(codigo), resultado(codigo)]);
    expect(respostas.sort()).toEqual(["codigo_invalido", "ok"]);
    expect(await resultado(codigo)).toBe("codigo_invalido");
  });

  it.each([
    [9, "ok"],
    [10, "codigo_invalido"],
  ])("depois de %i minutos: %s", async (minutos, esperado) => {
    const codigo = await receberCodigo();
    await dono.query("UPDATE verificacao SET expira_em = expira_em - make_interval(mins => $1)", [minutos]);
    expect(await resultado(codigo)).toBe(esperado);
  });

  it("5 erros bloqueiam, e um código novo não contorna o bloqueio", async () => {
    const codigo = await receberCodigo();
    for (let i = 0; i < 5; i++) expect(await resultado(errado(codigo))).toBe("codigo_invalido");
    expect(await resultado(codigo)).toBe("bloqueado");
    expect(await resultado(await receberCodigo())).toBe("bloqueado");
  });

  it("limita os pedidos de código para o mesmo e-mail", async () => {
    for (let i = 0; i < 5; i++) expect(await pedirCodigo(email, SEM_COOKIE)).toBe("ok");
    expect(await pedirCodigo(email, SEM_COOKIE)).toBe("bloqueado");
    expect(await codigosDe(email)).toHaveLength(5);
  });
});

describe("a resposta não revela se o e-mail existe", () => {
  it("nem ao pedir, nem ao errar, nem ao bloquear", async () => {
    const desconhecido = `ninguem${numero}@cedro.example`;
    for (const quem of [email, desconhecido]) {
      expect(await pedirCodigo(quem, SEM_COOKIE)).toBe("ok");
      const conhecido = (await codigosDe(email)).at(-1)!;
      for (let i = 0; i < 5; i++) expect(await resultado(errado(conhecido), quem)).toBe("codigo_invalido");
      expect(await resultado("123456", quem)).toBe("bloqueado");
    }
    expect(await codigosDe(desconhecido)).toEqual([]);
  });
});

describe("quem perde o acesso", () => {
  it("quem sai não volta com o mesmo cookie", async () => {
    const cookie = await entrar();
    const erro = vi.spyOn(console, "error");
    await obterAutenticacao().api.signOut({ headers: cookie });
    expect(erro).not.toHaveBeenCalled();
    expect(await obterSessao(cookie)).toBeNull();
  });

  it("pessoa desligada perde a sessão aberta na hora e não recebe código", async () => {
    const cookie = await entrar();
    await dono.query("UPDATE colaborador SET situacao = 'desligado' WHERE email = $1", [email]);
    expect(await obterSessao(cookie)).toBeNull();
    const antes = (await codigosDe(email)).length;
    expect(await pedirCodigo(email, SEM_COOKIE)).toBe("ok");
    expect(await codigosDe(email)).toHaveLength(antes);
  });

  it("empresa suspensa derruba a sessão aberta", async () => {
    const cookie = await entrar();
    await dono.query("UPDATE empresa SET situacao = 'suspensa' WHERE id = $1", [empresa]);
    try {
      expect(await obterSessao(cookie)).toBeNull();
    } finally {
      await dono.query("UPDATE empresa SET situacao = 'ativa' WHERE id = $1", [empresa]);
    }
  });
});

it("o banco não guarda o código, o e-mail digitado, o IP nem o navegador", async () => {
  const codigo = await receberCodigo();
  const { cookies } = await entrarComCodigo(
    email,
    await receberCodigo(),
    new Headers({ "x-forwarded-for": "203.0.113.7", "user-agent": "Navegador Teste" }),
  );
  expect(cookies.join()).toMatch(/HttpOnly/i);
  await receberCodigo();
  const { rows } = await dono.query(`
    SELECT coalesce(string_agg(linha, ' '), '') AS tudo FROM (
      SELECT s::text AS linha FROM sessao s UNION ALL SELECT v::text FROM verificacao v
      UNION ALL SELECT t::text FROM tentativa_entrada t) x`);
  for (const proibido of [codigo, email, "203.0.113.7", "Navegador Teste"]) expect(rows[0].tudo).not.toContain(proibido);
});

it("a aplicação não lê as sessões", async () => {
  const app = new pg.Client({ connectionString: inject("urlApp") });
  await app.connect();
  for (const tabela of ["sessao", "verificacao", "tentativa_entrada"]) {
    await expect(app.query(`SELECT 1 FROM ${tabela}`)).rejects.toMatchObject({ code: "42501" });
  }
  await app.end();
});
