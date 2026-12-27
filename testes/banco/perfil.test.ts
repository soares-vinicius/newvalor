import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from "vitest";
import type { Contexto } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { buscarPerfil, mudarNome } from "../../src/perfil/perfil";
import { ADMIN, apagarDados, BRISA, criarDados, PARCEIRO, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.BANCO_URL_ADMIN = inject("urlAdmin");
  process.env.BANCO_URL_PARCEIRO = inject("urlParceiro");
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("INSERT INTO usuario (id, email, papel) VALUES ($1, 'equipe@vantae.example', 'admin')", [ADMIN.usuarioId]);
  await dono.query("INSERT INTO usuario (id, email, papel, marca_id) VALUES ($1, 'parceiro@mercado.example', 'parceiro', $2)", [
    PARCEIRO.usuarioId,
    PARCEIRO.marcaId,
  ]);
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

const nomes = async () =>
  (await dono.query("SELECT id, nome FROM usuario WHERE nome <> ''")).rows as { id: string; nome: string }[];

const PERFIS: [Contexto, string, string | null][] = [
  [PESSOA_AURORA, "pessoa@aurora.example", "Empresa Aurora"],
  [RH_AURORA, "rh@aurora.example", "Empresa Aurora"],
  [PARCEIRO, "parceiro@mercado.example", "Mercado Exemplo"],
  [ADMIN, "equipe@vantae.example", null],
];

it.each(PERFIS)("$papel vê os próprios dados e muda só o próprio nome", async (contexto, email, organizacao) => {
  expect(await buscarPerfil(contexto)).toEqual({ nome: "", email, organizacao });
  expect(await mudarNome(contexto, "  Ana   d'Ávila ")).toEqual({ ok: true, nome: "Ana d'Ávila" });
  expect(await buscarPerfil(contexto)).toEqual({ nome: "Ana d'Ávila", email, organizacao });
  expect(await nomes()).toEqual([{ id: contexto.usuarioId, nome: "Ana d'Ávila" }]);
});

it("deixar em branco apaga o nome", async () => {
  await mudarNome(PESSOA_AURORA, "Ana");
  expect(await mudarNome(PESSOA_AURORA, "   ")).toEqual({ ok: true, nome: "" });
  expect(await nomes()).toEqual([]);
});

it("recusa nome longo demais ou com número, e mantém o anterior", async () => {
  await mudarNome(PESSOA_AURORA, "Ana");
  expect(await mudarNome(PESSOA_AURORA, "a".repeat(121))).toEqual({ ok: false, erro: "longo" });
  expect(await mudarNome(PESSOA_AURORA, "Ana 123")).toEqual({ ok: false, erro: "com_numero" });
  expect((await buscarPerfil(PESSOA_AURORA))?.nome).toBe("Ana");
  await expect(dono.query("UPDATE usuario SET nome = 'Ana 123'")).rejects.toMatchObject({ code: "23514" });
});

describe("quem não pode ver ou mudar o nome", () => {
  it("o RH não lê o nome que a pessoa escreveu, nem quando ela mudou o perfil", async () => {
    await mudarNome(PESSOA_AURORA, "Ana");
    for (const coluna of ["nome", "atualizado_em"]) {
      await expect(comContexto(RH_AURORA, (banco) => banco.query(`SELECT ${coluna} FROM usuario`))).rejects.toMatchObject({
        code: "42501",
      });
    }
  });

  it.each([RH_AURORA, PESSOA_AURORA, PARCEIRO])("$papel não altera a tabela direto", async (contexto) => {
    await expect(
      comContexto(contexto, (banco) => banco.query("UPDATE usuario SET nome = 'X' WHERE id = $1", [BRISA.colaborador])),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("sem contexto, não há perfil nem mudança", async () => {
    const app = new pg.Client({ connectionString: inject("urlApp") });
    await app.connect();
    expect((await app.query("SELECT * FROM meu_perfil()")).rows).toEqual([]);
    await app.query("SELECT mudar_meu_nome('X')");
    await app.end();
    expect(await nomes()).toEqual([]);
  });
});
