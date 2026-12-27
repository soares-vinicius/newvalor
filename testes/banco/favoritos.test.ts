import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import type { ContextoColaborador, ContextoRh } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { desligarColaborador } from "../../src/colaboradores/desligar";
import {
  avisarDaLoja,
  buscarLojaFavorita,
  contarNovas,
  favoritarLoja,
  favoritarOferta,
  listarFavoritos,
  marcarVistas,
} from "../../src/favoritos/favoritos";
import { buscarCondicoes, buscarOfertas } from "../../src/ofertas/buscar";
import { apagarDados, AURORA, BRISA, criarDados, MARCA, OFERTA, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const ANA = PESSOA_AURORA as ContextoColaborador;
const BIA: ContextoColaborador = {
  papel: "colaborador",
  usuarioId: BRISA.colaborador,
  empresaId: BRISA.empresa,
  colaboradorId: BRISA.colaborador,
  termosAceitos: true,
};

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("DELETE FROM favorito_oferta; DELETE FROM favorito_marca");
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

async function criar(titulo: string, situacao = "publicada", inicio = "now() - interval '1 day'") {
  const { rows } = await dono.query<{ id: string }>(
    `INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao)
     VALUES ($1, $2, 'mercado', 10, ${inicio}, now() + interval '1 day', 5, 1, $3) RETURNING id`,
    [MARCA, titulo, situacao],
  );
  return rows[0]!.id;
}
const novas = async (quem = ANA) => (await listarFavoritos(quem)).novas.map(({ titulo }) => titulo).sort();

it("a promoção favorita aparece marcada só para quem marcou, e clique repetido não duplica", async () => {
  await Promise.all([1, 2, 3].map(() => favoritarOferta(ANA, OFERTA, true)));
  expect((await listarFavoritos(ANA)).ofertas).toMatchObject([{ id: OFERTA, favorita: true }]);
  expect((await buscarCondicoes(ANA, OFERTA))!.favorita).toBe(true);
  expect((await buscarOfertas(ANA, {})).ofertas[0]!.favorita).toBe(true);

  expect((await listarFavoritos(BIA)).ofertas).toEqual([]);
  for (const outro of [BIA, RH_AURORA]) expect((await buscarOfertas(outro, {})).ofertas[0]!.favorita).toBe(false);

  await favoritarOferta(BIA, OFERTA, false);
  expect((await listarFavoritos(ANA)).ofertas).toHaveLength(1);
  await favoritarOferta(ANA, OFERTA, false);
  expect((await listarFavoritos(ANA)).ofertas).toEqual([]);
});

it("só marca promoção que dá para usar, e a pausada some da lista até voltar", async () => {
  for (const id of [await criar("Em análise", "em_analise"), "qualquer coisa"]) await favoritarOferta(ANA, id, true);
  await favoritarLoja(ANA, "qualquer coisa", true);
  expect((await dono.query("SELECT 1 FROM favorito_oferta UNION ALL SELECT 1 FROM favorito_marca")).rows).toEqual([]);

  await favoritarOferta(ANA, OFERTA, true);
  await dono.query("UPDATE oferta SET situacao = 'pausada'");
  expect((await listarFavoritos(ANA)).ofertas).toEqual([]);
  await dono.query("UPDATE oferta SET situacao = 'publicada' WHERE id = $1", [OFERTA]);
  expect((await listarFavoritos(ANA)).ofertas).toHaveLength(1);
});

it("o RH não lê nem grava favorito, nem da própria empresa", async () => {
  await favoritarOferta(ANA, OFERTA, true);
  await favoritarLoja(ANA, MARCA, true);
  for (const tabela of ["favorito_oferta", "favorito_marca"]) {
    expect((await comContexto(RH_AURORA, (banco) => banco.query(`SELECT 1 FROM ${tabela}`))).rows).toEqual([]);
  }
  const gravar = comContexto(RH_AURORA as ContextoRh, (banco) =>
    banco.query("INSERT INTO favorito_marca (colaborador_id, empresa_id, marca_id) VALUES ($1, $2, $3)", [
      AURORA.colaborador, AURORA.empresa, MARCA,
    ]),
  );
  await expect(gravar).rejects.toThrow("row-level security");
});

it("avisa só da loja com aviso ligado, e só do que entrou no ar depois", async () => {
  await criar("Futura", "publicada", "now() + interval '1 hour'");
  const emAnalise = await criar("Aprovada depois", "em_analise");
  await favoritarLoja(ANA, MARCA, true);
  await favoritarLoja(BIA, MARCA, true);
  expect(await buscarLojaFavorita(ANA, MARCA)).toEqual({ avisa: false });
  await avisarDaLoja(ANA, MARCA, true);
  expect((await listarFavoritos(ANA)).lojas).toEqual([{ id: MARCA, nome: "Mercado Exemplo", avisa: true, promocoes: 1 }]);
  expect(await novas()).toEqual([]);

  await criar("Nova");
  await dono.query("UPDATE oferta SET situacao = 'publicada' WHERE id = $1", [emAnalise]);
  expect(await novas()).toEqual(["Aprovada depois", "Nova"]);
  expect(await contarNovas(ANA)).toBe(2);
  expect(await contarNovas(BIA)).toBe(0);

  // A que já estava aprovada vira novidade quando começa a valer.
  await dono.query("UPDATE oferta SET inicio = now() WHERE titulo = 'Futura'");
  expect(await novas()).toContain("Futura");

  await avisarDaLoja(ANA, MARCA, false);
  expect(await novas()).toEqual([]);
});

it("retomar uma promoção pausada não avisa de novo", async () => {
  await favoritarLoja(ANA, MARCA, true);
  await avisarDaLoja(ANA, MARCA, true);
  await dono.query("UPDATE oferta SET situacao = 'pausada'");
  await dono.query("UPDATE oferta SET situacao = 'publicada'");
  expect(await novas()).toEqual([]);
});

it("marcar como vistas não esconde a promoção que chegou depois que a página abriu", async () => {
  await favoritarLoja(ANA, MARCA, true);
  await avisarDaLoja(ANA, MARCA, true);
  await criar("Vista");
  const { lidoEm } = await listarFavoritos(ANA);
  await dono.query("SELECT pg_sleep(0.01)");
  await criar("Chegou depois");
  // Data malformada, antiga ou futura não apaga avisos por engano.
  await marcarVistas(ANA, new Date("x"));
  await marcarVistas(ANA, new Date(0));
  expect(await novas()).toHaveLength(2);
  // O relógio do banco tem microssegundos e o da página não: 1 ms depois cobre a promoção já lida.
  await marcarVistas(ANA, new Date(lidoEm.getTime() + 1));
  expect(await novas()).toEqual(["Chegou depois"]);
  await marcarVistas(ANA, new Date("2099-01-01"));
  await criar("Depois de tudo");
  expect(await novas()).toEqual(["Depois de tudo"]);
});

it("desligar a pessoa apaga os favoritos dela e de mais ninguém", async () => {
  for (const pessoa of [ANA, BIA]) {
    await favoritarOferta(pessoa, OFERTA, true);
    await favoritarLoja(pessoa, MARCA, true);
  }
  await desligarColaborador(RH_AURORA as ContextoRh, AURORA.colaborador);
  for (const tabela of ["favorito_oferta", "favorito_marca"]) {
    expect((await dono.query(`SELECT colaborador_id FROM ${tabela}`)).rows, tabela).toEqual([{ colaborador_id: BRISA.colaborador }]);
  }
});
