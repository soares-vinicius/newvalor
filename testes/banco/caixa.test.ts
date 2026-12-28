import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import type { ContextoColaborador } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { gerarCupom, listarCupons, listarUsos, separarCodigo } from "../../src/cupons/cupons";
import { encerrarCaixa, validarCupom } from "../../src/cupons/validar";
import { protegerCodigo } from "../../src/lojas/codigo";
import { apagarDados, BRISA, criarDados, MARCA, OFERTA, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const PESSOA = PESSOA_AURORA as ContextoColaborador;
const LOJA = "ABCD-2345";
const OUTRA_LOJA = "WXYZ-6789";
let cupom: string;

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.BANCO_URL_LOJA = inject("urlLoja");
  process.env.LOJA_SEGREDO = "segredo-de-teste-com-32-caracteres-ou-mais";
  process.env.SITE_URL = "http://localhost:3000";
  process.env.BANCO_CONEXOES = "5";
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("DELETE FROM cupom; DELETE FROM tentativa_entrada");
  await dono.query(
    `INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) VALUES
       ('cccccccc-0000-4000-8000-000000000002', $1, 'Centro', 'Santos', $2),
       ('cccccccc-0000-4000-8000-000000000003', $1, 'Norte', 'Campinas', $3)`,
    [MARCA, protegerCodigo(LOJA), protegerCodigo(OUTRA_LOJA)],
  );
  await dono.query("INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) VALUES ($1, 'cccccccc-0000-4000-8000-000000000002', $2)", [
    OFERTA,
    MARCA,
  ]);
  await gerarCupom(PESSOA, OFERTA);
  cupom = (await listarCupons(PESSOA))[0]!.codigo;
});
afterAll(async () => {
  await encerrarCaixa();
  await encerrarBanco();
  await apagarDados(dono);
  await dono.query("DELETE FROM tentativa_entrada");
  await dono.end();
});

it("aceita o cupom, calcula a economia em centavos e registra o uso sem dados da pessoa", async () => {
  expect(await validarCupom(LOJA, cupom, 8499)).toEqual({
    ok: true,
    titulo: "10% na compra",
    tipo: "percentual",
    desconto: 10,
    descontoCentavos: null,
    leve: null,
    pague: null,
    beneficio: null,
    cashback: null,
    compra: 8499,
    economia: 849, // fração de centavo fica com a loja
  });
  const { rows } = await dono.query("SELECT ator, acao FROM registro_auditoria WHERE acao = 'cupom.usado'");
  expect(rows).toEqual([{ ator: "loja:cccccccc-0000-4000-8000-000000000002", acao: "cupom.usado" }]);
});

it("dez validações simultâneas aceitam só uma", async () => {
  const respostas = await Promise.all(Array.from({ length: 10 }, () => validarCupom(LOJA, cupom, 1000)));
  expect(respostas.filter(({ ok }) => ok)).toHaveLength(1);
  for (const resposta of respostas.filter(({ ok }) => !ok)) expect(resposta).toMatchObject({ motivo: "cupom_usado" });
});

it("recusa usado, vencido, cancelado, de outra loja e inexistente, cada um com seu motivo", async () => {
  expect(await validarCupom(OUTRA_LOJA, cupom, 1000)).toEqual({ ok: false, motivo: "loja_nao_participa" });
  expect(await validarCupom(LOJA, "000000000000", 1000)).toEqual({ ok: false, motivo: "cupom_inexistente" });
  await dono.query("UPDATE cupom SET expira_em = now() - interval '1 second'");
  expect(await validarCupom(LOJA, cupom, 1000)).toEqual({ ok: false, motivo: "cupom_vencido" });
  await dono.query("UPDATE cupom SET situacao = 'cancelado'");
  expect(await validarCupom(LOJA, cupom, 1000)).toEqual({ ok: false, motivo: "cupom_cancelado" });
  await dono.query("UPDATE cupom SET situacao = 'gerado', expira_em = now() + interval '1 hour'");
  expect(await validarCupom(LOJA, cupom, 1000)).toMatchObject({ ok: true });
  expect(await validarCupom(LOJA, cupom, 1000)).toEqual({ ok: false, motivo: "cupom_usado", usadoEm: expect.any(Date) });
});

it("sem o código certo da loja, nada é dito sobre o cupom", async () => {
  expect(await validarCupom("ZZZZ-9999", cupom, 1000)).toEqual({ ok: false, motivo: "loja_desconhecida" });
  expect(await validarCupom("", cupom, 1000)).toEqual({ ok: false, motivo: "loja_desconhecida" });
  expect(await listarCupons(PESSOA)).toHaveLength(1);
});

it("aceita os códigos com minúsculas, traços e letras trocadas por números parecidos", async () => {
  await dono.query("UPDATE cupom SET codigo = 'A0B1C2D3E4F5'");
  expect(await validarCupom(" abcd 2345 ", "ao-bl c2d3-e4f5", 1000)).toMatchObject({ ok: true });
  expect(separarCodigo("A0B1C2D3E4F5")).toBe("A0B1-C2D3-E4F5");
});

it("cinco cupons inventados bloqueiam só aquela loja, por 15 minutos", async () => {
  for (let vez = 0; vez < 5; vez++) await validarCupom(LOJA, `00000000000${vez}`, 1000);
  expect(await validarCupom(LOJA, cupom, 1000)).toEqual({ ok: false, motivo: "bloqueado" });
  expect(await validarCupom(OUTRA_LOJA, cupom, 1000)).toEqual({ ok: false, motivo: "loja_nao_participa" });
  await dono.query("UPDATE tentativa_entrada SET bloqueado_ate = now(), ultima_em = now() - interval '15 minutes'");
  expect(await validarCupom(LOJA, cupom, 1000)).toMatchObject({ ok: true });
});

it("um cupom aceito zera a contagem de erros", async () => {
  for (let vez = 0; vez < 4; vez++) await validarCupom(LOJA, `00000000000${vez}`, 1000);
  await validarCupom(LOJA, cupom, 1000);
  await validarCupom(LOJA, "000000000009", 1000);
  expect(await validarCupom(LOJA, cupom, 1000)).toMatchObject({ motivo: "cupom_usado" });
});

it("a economia da pessoa soma só cupons usados e confere com o que o caixa registrou", async () => {
  expect(await listarUsos(PESSOA)).toEqual({ usos: [], total: 0, saldo: 0 }); // o cupom aberto não conta
  await dono.query("UPDATE oferta SET limite_por_pessoa = 5");
  const economias: number[] = [];
  for (const compra of [8499, 1000]) {
    const { codigo } = (await listarCupons(PESSOA))[0]!;
    const validacao = await validarCupom(LOJA, codigo, compra);
    if (validacao.ok) economias.unshift(validacao.economia!);
    await gerarCupom(PESSOA, OFERTA);
  }
  await dono.query("UPDATE cupom SET situacao = 'cancelado' WHERE situacao = 'gerado'");
  await dono.query("UPDATE oferta SET situacao = 'pausada'"); // o histórico continua completo

  const { usos, total } = await listarUsos(PESSOA);
  expect(usos.map(({ economia }) => economia)).toEqual(economias);
  expect(usos[0]).toMatchObject({ titulo: "10% na compra", marca: "Mercado Exemplo", loja: "Centro, Santos" });
  const registro = await dono.query("SELECT sum(economia_centavos)::int AS soma FROM cupom WHERE situacao = 'usado'");
  expect(total).toBe(registro.rows[0].soma);
  expect(total).toBe(949);

  const outra = { ...PESSOA, usuarioId: BRISA.colaborador, colaboradorId: BRISA.colaborador, empresaId: BRISA.empresa };
  expect((await listarUsos(outra)).usos).toEqual([]);
  expect((await comContexto(RH_AURORA, (banco) => banco.query("SELECT * FROM meus_usos()"))).rows).toEqual([]);
});

it("a conexão do caixa não lê pessoas nem empresas", async () => {
  const loja = new pg.Client({ connectionString: inject("urlLoja") });
  await loja.connect();
  for (const tabela of ["colaborador", "empresa", "usuario", "registro_auditoria"]) {
    await expect(loja.query(`SELECT * FROM ${tabela}`)).rejects.toThrow("permission denied");
  }
  await expect(loja.query("SELECT colaborador_id FROM cupom")).rejects.toThrow("permission denied");
  await loja.end();
});

/** Troca a oferta de exemplo de tipo e devolve um cupom novo dela. */
async function comTipo(colunas: string): Promise<string> {
  await dono.query(`DELETE FROM cupom; UPDATE oferta SET desconto_percent = NULL, ${colunas}`);
  await gerarCupom(PESSOA, OFERTA);
  return (await listarCupons(PESSOA))[0]!.codigo;
}

it("desconto em reais nunca passa do valor da compra", async () => {
  const daCompra = await comTipo("tipo = 'valor', desconto_centavos = 2000, limite_por_pessoa = 2");
  expect(await validarCupom(LOJA, daCompra, 8499)).toMatchObject({ ok: true, descontoCentavos: 2000, economia: 2000 });
  await gerarCupom(PESSOA, OFERTA);
  expect(await validarCupom(LOJA, (await listarCupons(PESSOA))[0]!.codigo, 1500)).toMatchObject({ ok: true, economia: 1500 });
  expect((await listarUsos(PESSOA)).total).toBe(3500);
});

it.each([
  "tipo = 'leve_pague', leve = 2, pague = 1",
  "tipo = 'brinde', beneficio = '1 café'",
  "tipo = 'frete_gratis'",
  "tipo = 'servico', beneficio = 'Avaliação física'",
])("%s: aceita sem valor, uma vez só, e conta o uso sem economia", async (colunas) => {
  const codigo = await comTipo(colunas);
  const respostas = await Promise.all(Array.from({ length: 5 }, () => validarCupom(LOJA, codigo, null)));
  expect(respostas.filter(({ ok }) => ok)).toMatchObject([{ compra: null, economia: null }]);
  expect(await listarUsos(PESSOA)).toMatchObject({ usos: [{ titulo: "10% na compra", economia: null }], total: 0 });
});

it("valor digitado à toa em um brinde não vira economia", async () => {
  expect(await validarCupom(LOJA, await comTipo("tipo = 'brinde', beneficio = '1 café'"), 5000)).toMatchObject({ ok: true, economia: null });
});

it("desconto que depende da compra pede o valor, e o cupom continua valendo", async () => {
  expect(await validarCupom(LOJA, cupom, null)).toEqual({ ok: false, motivo: "valor_invalido" });
  const emReais = await comTipo("tipo = 'valor', desconto_centavos = 2000");
  expect(await validarCupom(LOJA, emReais, null)).toEqual({ ok: false, motivo: "valor_invalido" });
  expect(await validarCupom(LOJA, emReais, 5000)).toMatchObject({ ok: true });
});

it("mudar o tipo da promoção não muda o cupom já gerado", async () => {
  await dono.query("UPDATE oferta SET tipo = 'brinde', desconto_percent = NULL, beneficio = '1 café'");
  expect(await listarCupons(PESSOA)).toMatchObject([{ tipo: "percentual", desconto: 10, beneficio: null }]);
  expect(await validarCupom(LOJA, cupom, 1000)).toMatchObject({ ok: true, tipo: "percentual", economia: 100 });
});

it("o banco recusa oferta com dados de outro tipo ou sem os do seu", async () => {
  for (const colunas of ["tipo = 'valor'", "tipo = 'brinde', desconto_percent = NULL", "beneficio = '1 café'", "tipo = 'cashback', desconto_percent = NULL", "cashback_percent = 10",
    "tipo = 'cashback', desconto_percent = NULL, cashback_percent = 10, forma = 'codigo', codigo_promocional = 'NEXO10'", "leve = 3, pague = 2",
    "tipo = 'leve_pague', desconto_percent = NULL, leve = 2, pague = 2", "tipo = 'leve_pague', desconto_percent = NULL, leve = 2"]) {
    await expect(dono.query(`UPDATE oferta SET ${colunas}`), colunas).rejects.toMatchObject({ code: "23514" });
  }
});
