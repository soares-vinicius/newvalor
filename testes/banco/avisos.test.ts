import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it, vi } from "vitest";
import type { ContextoColaborador, ContextoRh } from "../../src/acesso/contexto";
import { aparelhoLigado, avisarNovidades, desligarAparelho, ligarAparelho, montarAviso } from "../../src/avisos/avisos";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { desligarColaborador } from "../../src/colaboradores/desligar";
import { avisarDaLoja, favoritarLoja } from "../../src/favoritos/favoritos";
import { ADMIN, apagarDados, AURORA, BRISA, criarDados, MARCA, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const ANA = PESSOA_AURORA as ContextoColaborador;
const BIA: ContextoColaborador = {
  papel: "colaborador",
  usuarioId: BRISA.colaborador,
  empresaId: BRISA.empresa,
  colaboradorId: BRISA.colaborador,
  termosAceitos: true,
};
const CELULAR = "https://fcm.googleapis.com/fcm/send/celular";
const TABLET = "https://web.push.apple.com/tablet";
const DA_BIA = "https://fcm.googleapis.com/fcm/send/bia";

const aviso = (quem: ContextoColaborador) => comContexto(quem, (banco) => montarAviso(banco, CELULAR));
const servico = vi.fn<(endereco: string, pedido: RequestInit) => Promise<Response>>();
const avisados = () => servico.mock.calls.map(([endereco]) => endereco).sort();

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.BANCO_URL_ADMIN = inject("urlAdmin");
  process.env.SITE_URL = "https://vantae.example";
  process.env.ENTRADA_SEGREDO = "segredo-usado-somente-nos-testes-0000";
  vi.stubGlobal("fetch", servico);
  vi.spyOn(console, "error").mockImplementation(() => {});
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("DELETE FROM aparelho_com_aviso; DELETE FROM aviso_enviado");
  servico.mockReset().mockImplementation(async () => new Response(null, { status: 201 }));
  await favoritarLoja(ANA, MARCA, true);
  await avisarDaLoja(ANA, MARCA, true);
});
afterAll(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

const publicar = (titulo: string) =>
  dono.query(
    `INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao)
     VALUES ($1, $2, 'mercado', 10, now(), now() + interval '1 day', 5, 1, 'publicada')`,
    [MARCA, titulo],
  );
async function publicarEAvisar(titulo: string) {
  servico.mockClear();
  await publicar(titulo);
  await avisarNovidades(ADMIN);
  return avisados();
}

it("ligar manda uma confirmação na hora, vazia, e não gasta o limite da semana", async () => {
  expect(await ligarAparelho(ANA, CELULAR)).toBe(true);
  expect(await aparelhoLigado(ANA, CELULAR)).toBe(true);
  expect(avisados()).toEqual([CELULAR]);
  expect(servico.mock.calls[0]![1].body).toBeUndefined();
  expect(await aviso(ANA)).toMatchObject({ titulo: "Avisos ligados" });
  expect((await dono.query("SELECT 1 FROM aviso_enviado")).rowCount).toBe(0);
});

it("se a confirmação não sai, ou o endereço não é de um navegador, os avisos não ficam ligados", async () => {
  expect(await ligarAparelho(ANA, "https://interno.example/")).toBe(false);
  expect(servico).not.toHaveBeenCalled();
  servico.mockRejectedValueOnce(new Error("sem conexão"));
  expect(await ligarAparelho(ANA, CELULAR)).toBe(false);
  servico.mockResolvedValueOnce(new Response(null, { status: 403 }));
  expect(await ligarAparelho(ANA, CELULAR)).toBe(false);
  expect(await aparelhoLigado(ANA, CELULAR)).toBe(false);
});

it("avisa só quem ligou no celular e na loja, em todos os aparelhos da pessoa", async () => {
  await ligarAparelho(ANA, CELULAR);
  await ligarAparelho(ANA, TABLET);
  await ligarAparelho(BIA, DA_BIA); // sem aviso em nenhuma loja
  await favoritarLoja(BIA, MARCA, true);
  expect(await publicarEAvisar("20% no hortifrúti")).toEqual([CELULAR, TABLET].sort());
  expect(await aviso(ANA)).toMatchObject({ titulo: "Mercado Exemplo", texto: "20% no hortifrúti" });
  expect(await aviso(BIA)).toBeNull();

  servico.mockClear();
  await avisarNovidades(ADMIN); // nada novo
  expect(avisados()).toEqual([]);
});

it("são no máximo dois avisos em sete dias, e o que ficou de fora entra no próximo", async () => {
  await ligarAparelho(ANA, CELULAR);
  expect(await publicarEAvisar("Primeira")).toEqual([CELULAR]);
  expect(await publicarEAvisar("Segunda")).toEqual([CELULAR]);
  expect(await aviso(ANA)).toMatchObject({ texto: "Segunda" });
  expect(await publicarEAvisar("Terceira")).toEqual([]);

  // Desligar e ligar de novo não zera o limite.
  await desligarAparelho(ANA, CELULAR);
  await ligarAparelho(ANA, CELULAR);
  expect(await publicarEAvisar("Quarta")).toEqual([]);

  await dono.query("UPDATE aviso_enviado SET penultimo = now() - interval '7 days'");
  expect(await publicarEAvisar("Quinta")).toEqual([CELULAR]);
  expect(await aviso(ANA)).toEqual({
    titulo: "2 promoções novas",
    texto: "Mercado Exemplo",
    endereco: "/clube/favoritos",
  });
});

it("duas aprovações ao mesmo tempo não avisam duas vezes", async () => {
  await ligarAparelho(ANA, CELULAR);
  servico.mockClear();
  await publicar("Nova");
  await Promise.all([1, 2, 3, 4].map(() => avisarNovidades(ADMIN)));
  expect(avisados()).toEqual([CELULAR]);
});

it("aparelho que sumiu é esquecido, e falha passageira não", async () => {
  await ligarAparelho(ANA, CELULAR);
  await ligarAparelho(ANA, TABLET);
  servico.mockImplementation(async (endereco) => new Response(null, { status: endereco === CELULAR ? 410 : 500 }));
  await publicarEAvisar("Nova");
  expect(await aparelhoLigado(ANA, CELULAR)).toBe(false);
  expect(await aparelhoLigado(ANA, TABLET)).toBe(true);
});

it("quem foi desligado ou é de empresa suspensa não recebe, e o desligamento apaga os aparelhos", async () => {
  await ligarAparelho(ANA, CELULAR);
  await dono.query("UPDATE empresa SET situacao = 'suspensa'");
  expect(await publicarEAvisar("Nova")).toEqual([]);
  await dono.query("UPDATE empresa SET situacao = 'ativa'");
  await avisarNovidades(ADMIN);
  expect(avisados()).toEqual([CELULAR]);
  await desligarColaborador(RH_AURORA as ContextoRh, AURORA.colaborador);
  for (const tabela of ["aparelho_com_aviso", "aviso_enviado"]) {
    expect((await dono.query(`SELECT 1 FROM ${tabela}`)).rowCount, tabela).toBe(0);
  }
});

it("nem o RH nem a equipe leem quem ligou os avisos", async () => {
  await ligarAparelho(ANA, CELULAR);
  await publicarEAvisar("Nova");
  for (const tabela of ["aparelho_com_aviso", "aviso_enviado"]) {
    expect((await comContexto(RH_AURORA, (banco) => banco.query(`SELECT 1 FROM ${tabela}`))).rowCount, tabela).toBe(0);
    await expect(comContexto(ADMIN, (banco) => banco.query(`SELECT 1 FROM ${tabela}`))).rejects.toThrow("permission denied");
  }
  await expect(comContexto(ANA, (banco) => banco.query("SELECT separar_avisos()"))).rejects.toThrow("permission denied");
});

it("promoção que saiu do ar por recusa na loja não gera aviso", async () => {
  await ligarAparelho(ANA, CELULAR);
  servico.mockClear();
  await publicar("Recusada");
  await dono.query("UPDATE oferta SET suspensa_em = now() WHERE titulo = 'Recusada'");
  await avisarNovidades(ADMIN);
  expect(avisados()).toEqual([]);
});
