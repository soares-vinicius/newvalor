import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import { prepararDemonstracao } from "../../banco/demonstracao.mjs";
import { prepararProducao } from "../../banco/producao.mjs";

/** Um banco vazio ao lado do banco dos outros testes, com o mesmo dono. */
const NOME = `vantae_producao_${process.pid}`;
const servidor = new pg.Client({ connectionString: process.env.BANCO_URL_TESTE });
const url = new URL(inject("urlDono"));
url.pathname = `/${NOME}`;
let pasta: string;
let esquema: string;

const preparar = (mudanca = "") => prepararProducao(url.href, {}, { pasta, esquema: esquema + mudanca });
async function consultar(sql: string) {
  const dono = new pg.Client({ connectionString: url.href });
  await dono.connect();
  try {
    return (await dono.query(sql)).rows;
  } finally {
    await dono.end();
  }
}

beforeAll(async () => {
  await servidor.connect();
  esquema = await readFile("banco/esquema.sql", "utf8");
});
beforeEach(async () => {
  pasta = await mkdtemp(path.join(tmpdir(), "migracoes-"));
  await servidor.query(`DROP DATABASE IF EXISTS ${NOME} WITH (FORCE)`);
  await servidor.query(`CREATE DATABASE ${NOME} OWNER ${new URL(inject("urlDono")).username}`);
  return () => rm(pasta, { recursive: true });
});
afterAll(async () => {
  await servidor.query(`DROP DATABASE IF EXISTS ${NOME} WITH (FORCE)`);
  await servidor.end();
});

it("cria o banco vazio, sem conta nenhuma, e publicar de novo não apaga nada", async () => {
  expect(await preparar()).toEqual(["criação"]);
  expect(await consultar("SELECT count(*)::int AS n FROM usuario")).toEqual([{ n: 0 }]);
  await consultar("INSERT INTO marca (nome) VALUES ('Marca que fica')");
  expect(await preparar("\n-- só um comentário")).toEqual([]);
  expect(await consultar("SELECT nome FROM marca")).toEqual([{ nome: "Marca que fica" }]);
});

it("aplica só a migração nova e guarda os dados", async () => {
  await writeFile(path.join(pasta, "0001-ja-no-esquema.sql"), "SELECT erro_se_rodar()");
  await preparar();
  await consultar("INSERT INTO marca (nome) VALUES ('Marca que fica')");
  await writeFile(path.join(pasta, "0002-nova.sql"), "ALTER TABLE marca ADD COLUMN teste text DEFAULT 'sim'");
  expect(await preparar("ALTER …")).toEqual(["0002-nova.sql"]);
  expect(await preparar("ALTER …")).toEqual([]);
  expect(await consultar("SELECT nome, teste FROM marca")).toEqual([{ nome: "Marca que fica", teste: "sim" }]);
});

it("para se o esquema mudou sem migração, e uma migração com erro não deixa nada pela metade", async () => {
  await preparar();
  await expect(preparar("ALTER …")).rejects.toThrow("sem um arquivo novo");
  await writeFile(path.join(pasta, "0001-boa.sql"), "ALTER TABLE marca ADD COLUMN teste text");
  await writeFile(path.join(pasta, "0002-ruim.sql"), "SELECT nada_disso()");
  await expect(preparar("ALTER …")).rejects.toThrow("nada_disso");
  await expect(consultar("SELECT teste FROM marca")).rejects.toMatchObject({ code: "42703" });
});

it("recusa o banco da demonstração e um banco desconhecido, e a demonstração recusa o da produção", async () => {
  await consultar("CREATE TABLE demonstracao (versao text)");
  await expect(preparar()).rejects.toThrow("demonstração");
  await consultar("ALTER TABLE demonstracao RENAME TO outra");
  await expect(preparar()).rejects.toThrow("Nada mudou");
  await consultar("DROP TABLE outra");
  await preparar();
  await expect(prepararDemonstracao(url.href, {})).rejects.toThrow("Nada foi apagado");
});
