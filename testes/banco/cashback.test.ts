import pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, expect, inject, it, vi } from "vitest";
import type { ContextoColaborador, ContextoRh } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { gerarCupom, listarCupons, listarUsos, resgatarCashback } from "../../src/cupons/cupons";
import { encerrarCaixa, validarCupom } from "../../src/cupons/validar";
import { protegerCodigo } from "../../src/lojas/codigo";
import { buscarOfertas } from "../../src/ofertas/buscar";
import { buscarParaEditar, enviarOferta } from "../../src/ofertas/ofertas";
import type { CamposDaOferta } from "../../src/ofertas/validar";
import { ADMIN, apagarDados, AURORA, BRISA, criarDados, MARCA, OFERTA, PARCEIRO, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const PESSOA = PESSOA_AURORA as ContextoColaborador;
const DA_BRISA = { ...PESSOA, usuarioId: BRISA.colaborador, colaboradorId: BRISA.colaborador, empresaId: BRISA.empresa };
const LOJA_ID = "cccccccc-0000-4000-8000-000000000002";
const LOJA = "ABCD-2345";

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.BANCO_URL_LOJA = inject("urlLoja");
  process.env.BANCO_URL_ADMIN = inject("urlAdmin");
  process.env.BANCO_URL_PARCEIRO = inject("urlParceiro");
  process.env.LOJA_SEGREDO = "segredo-de-teste-com-32-caracteres-ou-mais";
  process.env.SITE_URL = "http://localhost:3000";
  process.env.BANCO_CONEXOES = "5";
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("DELETE FROM cupom; DELETE FROM tentativa_entrada");
  await dono.query("INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) VALUES ($1, $2, 'Centro', 'Santos', $3)", [
    LOJA_ID,
    MARCA,
    protegerCodigo(LOJA),
  ]);
  await dono.query("INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) VALUES ($1, $2, $3)", [OFERTA, LOJA_ID, MARCA]);
  await dono.query("UPDATE oferta SET tipo = 'cashback', desconto_percent = NULL, cashback_percent = 10, limite_por_pessoa = 5");
});
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  await encerrarCaixa();
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

/** Gera um cupom e usa no caixa. */
async function comprar(compra: number | null, quem = PESSOA) {
  await gerarCupom(quem, OFERTA);
  return validarCupom(LOJA, (await listarCupons(quem))[0]!.codigo, compra);
}
const negado = { code: "42501" };

it("a pessoa paga tudo, e só o cupom usado vira saldo, sem somar na economia", async () => {
  await gerarCupom(PESSOA, OFERTA);
  expect(await listarUsos(PESSOA)).toEqual({ usos: [], total: 0, saldo: 0 });
  expect(await comprar(8499)).toMatchObject({ ok: true, tipo: "cashback", cashback: 10, compra: 8499, economia: null });
  await comprar(1000);
  const { usos, total, saldo } = await listarUsos(PESSOA);
  expect(usos.map(({ cashback }) => cashback)).toEqual([100, 849]); // fração de centavo não entra
  expect({ total, saldo }).toEqual({ total: 0, saldo: 949 });
});

it("o caixa pede o valor da compra, e o cupom continua valendo", async () => {
  expect(await comprar(null)).toEqual({ ok: false, motivo: "valor_invalido" });
  expect(await comprar(1000)).toMatchObject({ ok: true });
});

it("dez validações simultâneas do mesmo cupom rendem um cashback só", async () => {
  await gerarCupom(PESSOA, OFERTA);
  const { codigo } = (await listarCupons(PESSOA))[0]!;
  await Promise.all(Array.from({ length: 10 }, () => validarCupom(LOJA, codigo, 5000)));
  expect((await listarUsos(PESSOA)).saldo).toBe(500);
});

it("dez resgates simultâneos levam o saldo uma vez só, e o próximo uso recomeça a conta", async () => {
  await comprar(5000);
  await comprar(3000);
  const resgates = await Promise.all(Array.from({ length: 10 }, () => resgatarCashback(PESSOA)));
  expect(resgates.filter((total) => total > 0)).toEqual([800]);
  expect((await listarUsos(PESSOA)).saldo).toBe(0);
  const { rows } = await dono.query("SELECT ator, empresa_id FROM registro_auditoria WHERE acao = 'cashback.resgatado'");
  expect(rows).toEqual([{ ator: `colaborador:${AURORA.colaborador}`, empresa_id: AURORA.empresa }]);
  await comprar(2000);
  expect((await listarUsos(PESSOA)).saldo).toBe(200);
});

it("ninguém vê nem resgata o saldo de outra pessoa, e o RH não vê nada", async () => {
  await comprar(5000);
  expect(await resgatarCashback(DA_BRISA)).toBe(0);
  expect((await listarUsos(DA_BRISA)).usos).toEqual([]);
  const rh = RH_AURORA as ContextoRh;
  await expect(comContexto(rh, (banco) => banco.query("SELECT resgatar_cashback()"))).rejects.toThrow("colaborador_sem_acesso");
  expect((await comContexto(rh, (banco) => banco.query("SELECT cashback_centavos FROM cupom"))).rows).toEqual([]);
  await expect(comContexto(PARCEIRO, (banco) => banco.query("SELECT cashback_centavos FROM cupom"))).rejects.toMatchObject(negado);
  expect((await listarUsos(PESSOA)).saldo).toBe(500);
});

it("a conexão do caixa não lê o saldo nem o resgate", async () => {
  const loja = new pg.Client({ connectionString: inject("urlLoja") });
  await loja.connect();
  for (const coluna of ["cashback_centavos", "resgatado_em"]) {
    await expect(loja.query(`SELECT ${coluna} FROM cupom`)).rejects.toMatchObject(negado);
  }
  await expect(loja.query("SELECT resgatar_cashback()")).rejects.toMatchObject(negado);
  await loja.end();
});

it("quem foi desligado não resgata", async () => {
  await comprar(5000);
  await dono.query("UPDATE colaborador SET situacao = 'desligado' WHERE id = $1", [AURORA.colaborador]);
  await expect(resgatarCashback(PESSOA)).rejects.toThrow("colaborador_sem_acesso");
});

it("quem entra depois de o RH refazer a entrada não herda o saldo", async () => {
  await comprar(5000);
  await dono.query("UPDATE colaborador SET convite_em = now() WHERE id = $1", [AURORA.colaborador]);
  expect((await listarUsos(PESSOA)).saldo).toBe(0);
  expect(await resgatarCashback(PESSOA)).toBe(0);
});

it("mudar a porcentagem da promoção não muda o cupom já gerado", async () => {
  await gerarCupom(PESSOA, OFERTA);
  await dono.query("UPDATE oferta SET cashback_percent = 50");
  expect(await comprar(1000)).toMatchObject({ ok: true, cashback: 10 });
  expect((await listarUsos(PESSOA)).saldo).toBe(100);
});

it("o Parceiro só cria cashback na demonstração, e a busca o encontra", async () => {
  const campos: CamposDaOferta = {
    titulo: "Saldo de volta", descricao: "", naoValePara: "", precoInicial: "", categoria: "casa", tipo: "cashback", desconto: "", descontoEmReais: "", leve: "",
    pague: "", beneficio: "", cashback: "5", validade: "2099-12-31", forma: "cupom", codigoPromocional: "", limiteTotal: "10",
    limitePorPessoa: "1", imagemDescricao: "", etiquetas: "", publica: "", tituloBusca: "", descricaoBusca: "",
  };
  vi.stubEnv("DEMONSTRACAO", "");
  expect(await enviarOferta(PARCEIRO, campos, [LOJA_ID])).toEqual({ ok: false, erros: { tipo: "invalido" } });
  vi.stubEnv("DEMONSTRACAO", "1");
  expect(await enviarOferta(PARCEIRO, campos, [LOJA_ID])).toEqual({ ok: true });
  const { rows } = await dono.query("UPDATE oferta SET situacao = 'publicada' WHERE titulo = 'Saldo de volta' RETURNING id");
  expect((await buscarParaEditar(ADMIN, rows[0].id))!.campos).toMatchObject({ tipo: "cashback", cashback: "5" });
  expect((await buscarOfertas(PESSOA, { busca: "saldo cashback" })).ofertas).toMatchObject([{ titulo: "Saldo de volta", cashback: 5 }]);
});
