import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import type { ContextoColaborador, ContextoAdmin } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { listarAAvaliar, listarARepor, responderCupom } from "../../src/cupons/avaliar";
import { gerarCupom, listarCupons } from "../../src/cupons/cupons";
import { buscarCondicoes, buscarOfertas } from "../../src/ofertas/buscar";
import { conferirOferta, listarRecusas } from "../../src/ofertas/garantia";
import { buscarVersao, editarOferta, buscarParaEditar, listarOfertas, pausarOferta, retomarOferta } from "../../src/ofertas/ofertas";
import { ADMIN, apagarDados, AURORA, BRISA, criarDados, MARCA, OFERTA, PARCEIRO, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const LOJA = "cccccccc-0000-4000-8000-000000000002";
const ANA = PESSOA_AURORA as ContextoColaborador;
const BIA: ContextoColaborador = { ...ANA, usuarioId: BRISA.colaborador, colaboradorId: BRISA.colaborador, empresaId: BRISA.empresa };

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.BANCO_URL_ADMIN = inject("urlAdmin");
  process.env.BANCO_URL_PARCEIRO = inject("urlParceiro");
  process.env.BANCO_CONEXOES = "5"; // recusas simultâneas precisam de conexões diferentes
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query(`DELETE FROM cupom; DELETE FROM registro_auditoria;
    INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) VALUES ('${LOJA}', '${MARCA}', 'Centro', 'Santos', 'x');
    INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) VALUES ('${OFERTA}', '${LOJA}', '${MARCA}')`);
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

async function gerar(pessoa: ContextoColaborador): Promise<string> {
  const resultado = await gerarCupom(pessoa, OFERTA);
  if (!resultado.ok) throw new Error(resultado.motivo);
  return resultado.cupomId;
}
const recusar = async (pessoa: ContextoColaborador) => responderCupom(pessoa, await gerar(pessoa), false, LOJA);
const noAr = async () => (await buscarOfertas(ANA, {})).total === 1;
const usar = (cupomId: string) =>
  dono.query("UPDATE cupom SET situacao = 'usado', usado_em = now(), loja_id = $2, economia_centavos = 100 WHERE id = $1", [cupomId, LOJA]);
const vencer = () => dono.query("UPDATE cupom SET expira_em = now() - interval '1 second' WHERE situacao = 'gerado'");
const selo = async () => (await buscarCondicoes(ANA, OFERTA))!.conferidaEm;

it("a segunda recusa, de outra pessoa, tira a promoção do ar; conferir com a loja a traz de volta", async () => {
  expect(await recusar(ANA)).toBe(true);
  expect(await noAr()).toBe(true);
  expect(await recusar(BIA)).toBe(true);
  expect(await noAr()).toBe(false);
  expect(await buscarCondicoes(RH_AURORA, OFERTA)).toBeNull();

  const recusas = await listarRecusas(ADMIN);
  expect(recusas).toMatchObject([{ id: OFERTA, suspensa: true, pessoas: 2, lojas: [{ nome: "Centro, Santos", recusas: 2 }] }]);
  // A equipe não vê quem avisou.
  for (const quem of [AURORA.colaborador, BRISA.colaborador, "pessoa@"]) expect(JSON.stringify(recusas)).not.toContain(quem);

  expect(await conferirOferta(ADMIN, OFERTA)).toBe(true);
  expect(await noAr()).toBe(true);
  expect(await listarRecusas(ADMIN)).toEqual([]);
  expect((await selo())!.getTime()).toBeGreaterThan(Date.now() - 60_000);
  const { rows } = await dono.query("SELECT ator, acao FROM registro_auditoria WHERE acao LIKE 'oferta.%' ORDER BY id");
  expect(rows).toEqual([
    { ator: "sistema", acao: "oferta.suspensa" },
    { ator: `admin:${ADMIN.usuarioId}`, acao: "oferta.conferida" },
  ]);
});

it("recusas simultâneas de duas pessoas contam uma à outra", async () => {
  const [daAna, daBia] = [await gerar(ANA), await gerar(BIA)];
  await Promise.all([responderCupom(ANA, daAna, false), responderCupom(BIA, daBia, false)]);
  expect(await noAr()).toBe(false);
});

it("não conta a mesma pessoa duas vezes, recusa de mais de 7 dias nem cupom que a loja aceitou depois", async () => {
  await recusar(ANA);
  await vencer();
  await recusar(ANA);
  expect(await noAr()).toBe(true);

  await dono.query("UPDATE aviso_do_cupom SET avisado_em = now() - interval '8 days'");
  await recusar(BIA);
  expect(await noAr()).toBe(true);

  await dono.query("DELETE FROM cupom");
  const daAna = await gerar(ANA);
  await responderCupom(ANA, daAna, false);
  await usar(daAna);
  await recusar(BIA);
  expect(await noAr()).toBe(true);
  expect(await listarRecusas(ADMIN)).toMatchObject([{ pessoas: 1, suspensa: false }]);
});

it("a pessoa muda a resposta até a equipe conferir", async () => {
  const cupom = await gerar(ANA);
  await responderCupom(ANA, cupom, false, LOJA);
  await responderCupom(ANA, cupom, true);
  await recusar(BIA);
  expect(await noAr()).toBe(true);

  await responderCupom(ANA, cupom, false);
  expect(await noAr()).toBe(false);
  await conferirOferta(ADMIN, OFERTA);
  expect(await responderCupom(ANA, cupom, true)).toBe(false);
  expect(await listarAAvaliar(ANA)).toMatchObject([{ id: cupom, conferida: true }]);
});

it("só responde sobre o próprio cupom, ainda não usado e vencido há menos de 7 dias", async () => {
  const cupom = await gerar(ANA);
  expect(await responderCupom(BIA, cupom, false)).toBe(false);
  expect(await listarAAvaliar(BIA)).toEqual([]);
  expect(await responderCupom(ANA, "x'; DROP TABLE cupom", false)).toBe(false);
  await vencer();
  expect(await listarAAvaliar(ANA)).toMatchObject([{ id: cupom, vencido: true, funcionou: null }]);
  await dono.query("UPDATE cupom SET expira_em = now() - interval '8 days'");
  expect(await responderCupom(ANA, cupom, false)).toBe(false);
  await dono.query("UPDATE cupom SET expira_em = now() + interval '1 day'");
  await usar(cupom);
  expect(await responderCupom(ANA, cupom, false)).toBe(false);
});

it("quem teve a recusa ganha outro cupom uma vez, mesmo esgotado e sem gastar o total", async () => {
  await dono.query("UPDATE oferta SET limite_total = 2");
  await recusar(ANA);
  await recusar(BIA);
  await vencer();
  expect(await listarARepor(ANA)).toEqual([]);
  await conferirOferta(ADMIN, OFERTA);
  expect(await listarARepor(ANA)).toEqual([{ ofertaId: OFERTA, titulo: "10% na compra", marca: "Mercado Exemplo" }]);

  const novo = await gerar(ANA);
  expect(await gerar(ANA)).toBe(novo); // clique repetido
  expect((await dono.query("SELECT emitidos FROM oferta")).rows).toEqual([{ emitidos: 2 }]);
  expect(await listarARepor(ANA)).toEqual([]);

  // O cupom dado no lugar do outro também pode ser recusado, mas não dá direito a um terceiro.
  await responderCupom(ANA, novo, false);
  await conferirOferta(ADMIN, OFERTA);
  await vencer();
  expect(await listarARepor(ANA)).toEqual([]);
  expect(await gerarCupom(ANA, OFERTA)).toEqual({ ok: false, motivo: "oferta_esgotada" });
  expect(await listarARepor(BIA)).toHaveLength(1);
});

it("o cupom de reposição não passa do limite por pessoa", async () => {
  await recusar(ANA);
  await vencer();
  await usar(await gerar(ANA));
  await conferirOferta(ADMIN, OFERTA);
  expect(await listarARepor(ANA)).toEqual([]);
  expect(await gerarCupom(ANA, OFERTA)).toEqual({ ok: false, motivo: "limite_por_pessoa" });
});

it("fora do ar, o cupom já gerado continua com a pessoa e avisa; o Parceiro não desfaz", async () => {
  await recusar(ANA);
  await recusar(BIA);
  expect(await listarCupons(ANA)).toMatchObject([{ suspensa: true }]);
  expect(await listarOfertas(PARCEIRO)).toMatchObject([{ situacao: "publicada", suspensa: true }]);
  await pausarOferta(PARCEIRO, OFERTA);
  await retomarOferta(PARCEIRO, OFERTA);
  expect(await noAr()).toBe(false);
  await expect(
    comContexto(PARCEIRO, (banco) => banco.query("UPDATE oferta SET suspensa_em = NULL WHERE id = $1", [OFERTA])),
  ).rejects.toMatchObject({ code: "42501" });
  await expect(comContexto(PARCEIRO, (banco) => banco.query("SELECT * FROM aviso_do_cupom"))).rejects.toMatchObject({ code: "42501" });
});

it("só a equipe confere, e ninguém lê os avisos direto da tabela", async () => {
  await expect(comContexto(ANA, (banco) => banco.query("SELECT conferir_oferta($1)", [OFERTA]))).rejects.toMatchObject({ code: "42501" });
  await expect(comContexto(ADMIN, (banco) => banco.query("SELECT * FROM aviso_do_cupom"))).rejects.toMatchObject({ code: "42501" });
  await recusar(ANA);
  expect((await comContexto(RH_AURORA, (banco) => banco.query("SELECT * FROM aviso_do_cupom"))).rows).toEqual([]);
  expect((await comContexto(RH_AURORA, (banco) => banco.query("SELECT * FROM cupons_a_avaliar()"))).rows).toEqual([]);
  expect(await conferirOferta(ADMIN, "não existe")).toBe(false);
});

it("o selo usa o último cupom aceito e recomeça quando as condições mudam", async () => {
  expect(await selo()).toBeNull();
  await usar(await gerar(ANA));
  expect(await selo()).not.toBeNull();

  const equipe: ContextoAdmin = ADMIN;
  const versao = (await buscarVersao(equipe, OFERTA))!;
  const { campos, lojas } = (await buscarParaEditar(equipe, OFERTA))!;
  const novos = { ...campos, desconto: "30", naoValePara: "  Bebidas\n e feriados ", precoInicial: "R$ 1.029,90" };
  expect(await editarOferta(equipe, OFERTA, novos, lojas, "manter", versao)).toEqual({ ok: true });
  expect(await buscarCondicoes(ANA, OFERTA)).toMatchObject({ desconto: 30, naoValePara: "Bebidas e feriados", precoInicialCentavos: 1029_90, conferidaEm: null });
  expect((await buscarParaEditar(equipe, OFERTA))!.campos.precoInicial).toBe("1029,90");

  await responderCupom(BIA, await gerar(BIA), true);
  expect(await selo()).not.toBeNull();
});
