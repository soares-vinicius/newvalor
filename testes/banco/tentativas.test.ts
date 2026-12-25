import pg from "pg";
import { afterAll, beforeAll, expect, inject, it } from "vitest";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const entrada = new pg.Pool({ connectionString: inject("urlEntrada"), max: 10 });

beforeAll(() => dono.connect());
afterAll(async () => {
  await entrada.end();
  await dono.end();
});

/** Cada teste usa uma chave própria, como se fosse outra pessoa. */
const chaveDe = (nome: string) => Buffer.from(nome.padEnd(32, "."));
const tentar = async (chave: Buffer): Promise<boolean> =>
  (await entrada.query("SELECT reservar_tentativa($1) AS pode", [chave])).rows[0].pode;
const passarMinutos = (chave: Buffer, minutos: number) =>
  dono.query(
    `UPDATE tentativa_entrada SET ultima_em = ultima_em - make_interval(mins => $2),
            bloqueado_ate = bloqueado_ate - make_interval(mins => $2) WHERE chave = $1`,
    [chave, minutos],
  );

it("5 erros bloqueiam por 15 minutos", async () => {
  const chave = chaveDe("cinco");
  for (let i = 0; i < 5; i++) expect(await tentar(chave)).toBe(true);
  expect(await tentar(chave)).toBe(false);
  await passarMinutos(chave, 14);
  expect(await tentar(chave)).toBe(false);
  await passarMinutos(chave, 1);
  expect(await tentar(chave)).toBe(true);
});

it("tentar durante o bloqueio não aumenta o prazo", async () => {
  const chave = chaveDe("prazo");
  for (let i = 0; i < 5; i++) await tentar(chave);
  await passarMinutos(chave, 10);
  expect(await tentar(chave)).toBe(false);
  await passarMinutos(chave, 5);
  expect(await tentar(chave)).toBe(true);
});

it("20 tentativas simultâneas: só 5 passam", async () => {
  const chave = chaveDe("simultaneas");
  const respostas = await Promise.all(Array.from({ length: 20 }, () => tentar(chave)));
  expect(respostas.filter(Boolean)).toHaveLength(5);
});

it("entrar com sucesso zera a contagem", async () => {
  const chave = chaveDe("sucesso");
  for (let i = 0; i < 4; i++) await tentar(chave);
  await entrada.query("SELECT limpar_tentativas($1)", [chave]);
  for (let i = 0; i < 5; i++) expect(await tentar(chave)).toBe(true);
  expect(await tentar(chave)).toBe(false);
});

it("o erro de uma pessoa não bloqueia outra", async () => {
  for (let i = 0; i < 6; i++) await tentar(chaveDe("uma"));
  expect(await tentar(chaveDe("outra"))).toBe(true);
});

it("o papel da entrada não lê a tabela nem dados de empresa", async () => {
  for (const tabela of ["tentativa_entrada", "colaborador", "cupom"]) {
    await expect(entrada.query(`SELECT 1 FROM ${tabela}`)).rejects.toMatchObject({ code: "42501" });
  }
});
