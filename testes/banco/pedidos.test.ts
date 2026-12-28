import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import type { ContextoColaborador, ContextoRh } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { desligarColaborador } from "../../src/colaboradores/desligar";
import { listarMaisPedidas, listarPedidos, PEDIDOS_POR_PESSOA, pedirLoja, retirarPedido } from "../../src/pedidos/pedidos";
import { ADMIN, apagarDados, AURORA, BRISA, criarDados, MARCA, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const ANA = PESSOA_AURORA as ContextoColaborador;
const BIA: ContextoColaborador = { ...ANA, usuarioId: BRISA.colaborador, empresaId: BRISA.empresa, colaboradorId: BRISA.colaborador };

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.BANCO_URL_ADMIN = inject("urlAdmin");
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("DELETE FROM pedido_de_loja");
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

it("a equipe vê as mais pedidas primeiro, juntando as escritas parecidas, sem saber quem pediu", async () => {
  await pedirLoja(ANA, { nome: "Papelaria Inventada", cidade: "Campinas" });
  await pedirLoja(ANA, { nome: " Doceria  D'Ouro ", cidade: "São Paulo" });
  await pedirLoja(BIA, { nome: "doceria douro", cidade: "sao paulo" });
  const lista = await listarMaisPedidas(ADMIN);
  expect(lista.map(({ pessoas }) => pessoas)).toEqual([2, 1]);
  expect(Object.keys(lista[0]!).sort()).toEqual(["cidade", "nome", "pessoas", "ultimoEm"]);
  for (const coluna of ["colaborador_id", "empresa_id", "id"]) {
    await expect(comContexto(ADMIN, (banco) => banco.query(`SELECT ${coluna} FROM pedido_de_loja`))).rejects.toThrow("permission denied");
  }
});

it("pedir de novo não conta duas vezes, nem com cliques simultâneos", async () => {
  const pedido = { nome: "Doceria", cidade: "Santos" };
  const respostas = await Promise.all([1, 2, 3].map(() => pedirLoja(ANA, pedido)));
  expect(respostas.map((resposta) => resposta.ok && resposta.situacao).sort()).toEqual(["novo", "repetido", "repetido"]);
  expect(await listarMaisPedidas(ADMIN)).toMatchObject([{ pessoas: 1 }]);
});

it("cada pessoa vê e retira só os próprios pedidos, e o RH não vê nenhum", async () => {
  await pedirLoja(ANA, { nome: "Doceria", cidade: "Santos" });
  const { id } = (await listarPedidos(ANA))[0]!;
  expect(await listarPedidos(BIA)).toEqual([]);
  await retirarPedido(BIA, id);
  await retirarPedido(ANA, "qualquer coisa");
  expect(await listarPedidos(ANA)).toHaveLength(1);
  expect((await comContexto(RH_AURORA, (banco) => banco.query("SELECT 1 FROM pedido_de_loja"))).rows).toEqual([]);
  await retirarPedido(ANA, id);
  expect(await listarPedidos(ANA)).toEqual([]);
});

it("a loja que entra no clube sai da lista da equipe e aparece marcada para a pessoa, só naquela cidade", async () => {
  for (const cidade of ["Santos", "Campinas"]) await pedirLoja(ANA, { nome: "mercado exemplo", cidade });
  await dono.query("INSERT INTO loja (marca_id, nome, cidade, codigo_hash) VALUES ($1, 'Centro', 'Santos', 'x')", [MARCA]);
  expect((await listarMaisPedidas(ADMIN)).map(({ cidade }) => cidade)).toEqual(["Campinas"]);
  expect((await listarPedidos(ANA)).map(({ cidade, noClube }) => [cidade, noClube]).sort()).toEqual([["Campinas", false], ["Santos", true]]);
  expect(await pedirLoja(BIA, { nome: "Mercado Exemplo", cidade: "Santos" })).toEqual({ ok: true, situacao: "no_clube" });
  await dono.query("UPDATE marca SET situacao = 'inativa'");
  expect(await listarMaisPedidas(ADMIN)).toHaveLength(2);
});

it("recusa nome vazio ou com número longo, cidade desconhecida e pedidos demais", async () => {
  const invalidos = { ok: false, erros: { nome: "invalido", cidade: "invalido" } };
  expect(await pedirLoja(ANA, { nome: " ", cidade: "" })).toEqual(invalidos);
  expect(await pedirLoja(ANA, { nome: "000.000.000-00", cidade: "Cidade Que Não Existe" })).toEqual(invalidos);
  expect(await pedirLoja(ANA, { nome: "!!!", cidade: "Santos" })).toEqual({ ok: false, erros: { nome: "invalido" } });
  for (let n = 0; n < PEDIDOS_POR_PESSOA; n++) await pedirLoja(ANA, { nome: `Loja ${n}`, cidade: "Santos" });
  expect(await pedirLoja(ANA, { nome: "Mais uma", cidade: "Santos" })).toEqual({ ok: false, limite: true });
});

it("desligar a pessoa apaga os pedidos dela e de mais ninguém", async () => {
  for (const pessoa of [ANA, BIA]) await pedirLoja(pessoa, { nome: "Doceria", cidade: "Santos" });
  await desligarColaborador(RH_AURORA as ContextoRh, AURORA.colaborador);
  expect((await dono.query("SELECT colaborador_id FROM pedido_de_loja")).rows).toEqual([{ colaborador_id: BRISA.colaborador }]);
});
