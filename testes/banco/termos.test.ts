import { readFile } from "node:fs/promises";
import { NextRequest } from "next/server";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it, vi } from "vitest";
import type { Contexto, ContextoColaborador } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { buscarContexto } from "../../src/entrada/contexto";
import { aceitarTermos, buscarAceite } from "../../src/termos/aceite";
import { VERSAO_DOS_TERMOS } from "../../src/termos/texto";
import { apagarDados, AURORA, BRISA, criarDados, OFERTA } from "./dados";

const sessao = vi.hoisted(() => ({ atual: null as Contexto | null }));
vi.mock("../../src/acesso/sessao", () => ({ obterSessao: async () => sessao.atual }));

const dono = new pg.Client({ connectionString: inject("urlDono") });
const entrada = new pg.Pool({ connectionString: inject("urlEntrada"), max: 1 });
const PESSOA: ContextoColaborador = {
  papel: "colaborador",
  usuarioId: AURORA.colaborador,
  empresaId: AURORA.empresa,
  colaboradorId: AURORA.colaborador,
  termosAceitos: false,
};

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("DELETE FROM cupom");
  await dono.query("UPDATE colaborador SET situacao = 'convidado', termos_aceitos_em = NULL, termos_versao = NULL");
});
afterAll(async () => {
  await encerrarBanco();
  await entrada.end();
  await apagarDados(dono);
  await dono.end();
});

const gerarCupom = () => comContexto(PESSOA, (banco) => banco.query("SELECT gerar_cupom($1)", [OFERTA]));
const situacaoDe = async (id: string) =>
  (await dono.query("SELECT situacao, termos_versao FROM colaborador WHERE id = $1", [id])).rows[0];

it("sem aceite não há cupom; depois do aceite, há", async () => {
  await expect(gerarCupom()).rejects.toThrow("colaborador_sem_acesso");
  expect(await buscarContexto(entrada, AURORA.colaborador)).toEqual(PESSOA);

  expect(await aceitarTermos(PESSOA, VERSAO_DOS_TERMOS)).toBe(true);
  expect((await gerarCupom()).rowCount).toBe(1);
  expect(await buscarContexto(entrada, AURORA.colaborador)).toEqual({ ...PESSOA, termosAceitos: true });
});

it("grava a data e a versão, só para quem aceitou, e repetir não muda a data", async () => {
  expect(await buscarAceite(PESSOA)).toBeNull();
  await aceitarTermos(PESSOA, VERSAO_DOS_TERMOS);
  const primeiro = await buscarAceite(PESSOA);
  expect(primeiro).toEqual({ em: expect.any(Date), versao: VERSAO_DOS_TERMOS });
  expect(Math.abs(primeiro!.em.getTime() - Date.now())).toBeLessThan(60_000);

  await aceitarTermos(PESSOA, VERSAO_DOS_TERMOS);
  expect(await buscarAceite(PESSOA)).toEqual(primeiro);
  expect(await situacaoDe(BRISA.colaborador)).toEqual({ situacao: "convidado", termos_versao: null });
});

it("texto novo pede aceite novo, sem perder a conta", async () => {
  await dono.query("UPDATE colaborador SET situacao = 'ativo', termos_aceitos_em = '2026-12-26', termos_versao = '2026-12-26' WHERE id = $1", [
    AURORA.colaborador,
  ]);
  expect(await buscarContexto(entrada, AURORA.colaborador)).toEqual(PESSOA);
  await aceitarTermos(PESSOA, VERSAO_DOS_TERMOS);
  expect(await situacaoDe(AURORA.colaborador)).toEqual({ situacao: "ativo", termos_versao: VERSAO_DOS_TERMOS });
  expect(await buscarContexto(entrada, AURORA.colaborador)).toEqual({ ...PESSOA, termosAceitos: true });
});

it("as contas de exemplo já aceitaram a versão atual", async () => {
  expect(await readFile("banco/exemplo.sql", "utf8")).toContain(`'${VERSAO_DOS_TERMOS}'`);
});

it("não aceita uma versão diferente da que está no ar", async () => {
  expect(await aceitarTermos(PESSOA, "2020-01-01")).toBe(false);
  expect(await situacaoDe(AURORA.colaborador)).toEqual({ situacao: "convidado", termos_versao: null });
});

it("quem foi desligado não reativa a conta aceitando os termos", async () => {
  await dono.query("UPDATE colaborador SET situacao = 'desligado' WHERE id = $1", [AURORA.colaborador]);
  await aceitarTermos(PESSOA, VERSAO_DOS_TERMOS);
  expect(await situacaoDe(AURORA.colaborador)).toEqual({ situacao: "desligado", termos_versao: null });
});

it("as rotas recusam quem ainda não aceitou", async () => {
  sessao.atual = PESSOA;
  const { GET } = await import("../../src/app/api/empresas/[empresaId]/route");
  const resposta = await GET(new NextRequest("http://localhost/"), {
    params: Promise.resolve({ empresaId: AURORA.empresa }),
  });
  expect(resposta.status).toBe(403);
  expect(await resposta.json()).toEqual({ erro: "Leia e aceite os termos para continuar." });
});
