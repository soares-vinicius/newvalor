import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import type { ContextoColaborador } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { gerarCupom, listarCupons, separarCodigo } from "../../src/cupons/cupons";
import { buscarOfertas } from "../../src/ofertas/buscar";
import { apagarDados, BRISA, criarDados, MARCA, OFERTA, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const LOJA = "cccccccc-0000-4000-8000-000000000002";
const OUTRA_LOJA = "cccccccc-0000-4000-8000-000000000003";
const PESSOA = PESSOA_AURORA as ContextoColaborador;
const DA_BRISA: ContextoColaborador = {
  ...PESSOA,
  usuarioId: BRISA.colaborador,
  colaboradorId: BRISA.colaborador,
  empresaId: BRISA.empresa,
};

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.BANCO_CONEXOES = "5"; // cliques simultâneos precisam de conexões diferentes
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query(`DELETE FROM cupom;
    INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) VALUES
      ('${LOJA}', '${MARCA}', 'Centro', 'Santos', 'x'), ('${OUTRA_LOJA}', '${MARCA}', 'Norte', 'Campinas', 'y');
    INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) VALUES ('${OFERTA}', '${LOJA}', '${MARCA}')`);
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

const recusa = async () => {
  const resultado = await gerarCupom(PESSOA, OFERTA);
  return resultado.ok ? null : resultado.motivo;
};

it("dez cliques simultâneos geram um só cupom", async () => {
  const respostas = await Promise.all(Array.from({ length: 10 }, () => gerarCupom(PESSOA, OFERTA)));
  const [cupom, ...outros] = await listarCupons(PESSOA);
  expect(outros).toEqual([]);
  expect(respostas).toEqual(respostas.map(() => ({ ok: true, cupomId: cupom!.id })));
  expect(cupom).toMatchObject({ titulo: "10% na compra", marca: "Mercado Exemplo", desconto: 10, lojas: ["Centro, Santos"] });
  expect((await dono.query("SELECT 1 FROM cupom")).rows).toHaveLength(1);
});

it("respeita a validade: não gera fora do prazo, e o cupom nunca passa do fim da promoção", async () => {
  await dono.query("UPDATE oferta SET fim = now() + interval '2 hours'");
  await gerarCupom(PESSOA, OFERTA);
  const { rows } = await dono.query("SELECT c.expira_em = o.fim AS igual FROM cupom c JOIN oferta o ON o.id = c.oferta_id");
  expect(rows).toEqual([{ igual: true }]);

  await dono.query("DELETE FROM cupom; UPDATE oferta SET fim = now() - interval '1 second'");
  expect(await recusa()).toBe("oferta_indisponivel");
});

it("vale por no máximo 24 horas; depois some da lista e a pessoa gera outro", async () => {
  await gerarCupom(PESSOA, OFERTA);
  const [primeiro] = await listarCupons(PESSOA);
  const horas = (primeiro!.expiraEm.getTime() - Date.now()) / 3_600_000;
  expect(horas).toBeGreaterThan(23.9);
  expect(horas).toBeLessThanOrEqual(24.01);

  await dono.query("UPDATE cupom SET expira_em = now() - interval '1 second'");
  expect(await listarCupons(PESSOA)).toEqual([]);
  expect(await recusa()).toBeNull();
  expect((await listarCupons(PESSOA))[0]!.codigo).not.toBe(primeiro!.codigo);
});

it("respeita o limite por pessoa e o total", async () => {
  await gerarCupom(PESSOA, OFERTA);
  await dono.query("UPDATE cupom SET situacao = 'usado', usado_em = now(), loja_id = $1, economia_centavos = 100", [LOJA]);
  expect(await recusa()).toBe("limite_por_pessoa");
  await dono.query("UPDATE oferta SET limite_por_pessoa = 5, limite_total = 1");
  expect(await recusa()).toBe("oferta_esgotada");
});

it("cupom que venceu ou foi cancelado sem uso volta para o limite da promoção", async () => {
  await dono.query("UPDATE oferta SET limite_total = 1, limite_por_pessoa = 5");
  const noCatalogo = async () => (await buscarOfertas(DA_BRISA, {})).total;
  const daBrisa = async () => {
    const resultado = await gerarCupom(DA_BRISA, OFERTA);
    return resultado.ok ? null : resultado.motivo;
  };
  await gerarCupom(PESSOA, OFERTA);
  expect([await daBrisa(), await noCatalogo()]).toEqual(["oferta_esgotada", 0]);

  await dono.query("UPDATE cupom SET expira_em = now() - interval '2 minutes'");
  expect(await noCatalogo()).toBe(1);
  expect(await daBrisa()).toBeNull();
  expect([await recusa(), await noCatalogo()]).toEqual(["oferta_esgotada", 0]);

  await dono.query("UPDATE cupom SET situacao = 'cancelado' WHERE situacao = 'gerado'");
  expect(await noCatalogo()).toBe(1);
  expect(await recusa()).toBeNull();
});

it("cupom usado não volta para o limite, nem depois do prazo", async () => {
  await dono.query("UPDATE oferta SET limite_total = 1, limite_por_pessoa = 5");
  await gerarCupom(PESSOA, OFERTA);
  await dono.query(
    "UPDATE cupom SET situacao = 'usado', usado_em = now(), loja_id = $1, economia_centavos = 100, expira_em = now() - interval '1 day'",
    [LOJA],
  );
  expect(await gerarCupom(DA_BRISA, OFERTA)).toEqual({ ok: false, motivo: "oferta_esgotada" });
});

it("respeita a cidade: o cupom só vale nas lojas da promoção", async () => {
  await gerarCupom(PESSOA, OFERTA);
  const [cupom] = await listarCupons(PESSOA);
  const loja = new pg.Client({ connectionString: inject("urlLoja") });
  await loja.connect();
  const usar = (onde: string) => loja.query("SELECT usar_cupom($1, $2, 1000)", [cupom!.codigo, onde]);
  await expect(usar(OUTRA_LOJA)).rejects.toThrow("loja_nao_participa");
  await expect(usar(LOJA)).resolves.toBeDefined();
  await loja.end();
  expect(await listarCupons(PESSOA)).toEqual([]);
});

it("o código tem 12 símbolos sorteados e não se parece com o anterior", async () => {
  const codigos: string[] = [];
  for (let vez = 0; vez < 20; vez++) {
    await gerarCupom(PESSOA, OFERTA);
    codigos.push((await listarCupons(PESSOA))[0]!.codigo);
    await dono.query("DELETE FROM cupom");
  }
  for (const codigo of codigos) expect(codigo).toMatch(/^[0-9A-F]{12}$/);
  // Se houvesse sequência ou relógio no código, os começos se repetiriam.
  expect(new Set(codigos.map((codigo) => codigo.slice(0, 6))).size).toBe(20);
  expect(separarCodigo("A1B2C3D4E5F6")).toBe("A1B2-C3D4-E5F6");
});

it("pausar a promoção ou inativar a marca não esconde o cupom já gerado", async () => {
  await gerarCupom(PESSOA, OFERTA);
  await dono.query("UPDATE oferta SET situacao = 'pausada'; UPDATE marca SET situacao = 'inativa'");
  expect(await listarCupons(PESSOA)).toMatchObject([{ titulo: "10% na compra", marca: "Mercado Exemplo" }]);
  expect(await recusa()).toBe("oferta_indisponivel");
});

it("cada pessoa vê só o próprio cupom, e o RH não vê nenhum", async () => {
  await gerarCupom(PESSOA, OFERTA);
  expect(await listarCupons(DA_BRISA)).toEqual([]);
  expect(await listarCupons({ ...PESSOA, empresaId: BRISA.empresa })).toEqual([]);
  expect((await comContexto(RH_AURORA, (banco) => banco.query("SELECT * FROM meus_cupons()"))).rows).toEqual([]);
});

it("pessoa desligada não gera, e o cupom aberto dela é cancelado", async () => {
  await gerarCupom(PESSOA, OFERTA);
  await dono.query("UPDATE colaborador SET situacao = 'desligado' WHERE id = $1", [PESSOA.colaboradorId]);
  expect(await listarCupons(PESSOA)).toEqual([]);
  expect(await recusa()).toBe("colaborador_sem_acesso");
});

it("endereço alterado é tratado como promoção que não existe", async () => {
  expect(await gerarCupom(PESSOA, "x'; DROP TABLE cupom")).toEqual({ ok: false, motivo: "oferta_indisponivel" });
});
