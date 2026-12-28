import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import type { ContextoRh } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { buscarPainel } from "../../src/relatorio/painel";
import { montarRelatorio } from "../../src/relatorio/arquivo";
import { apagarDados, AURORA, BRISA, criarDados, MARCA, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const admin = new pg.Client({ connectionString: inject("urlAdmin") });
const RH = RH_AURORA as ContextoRh;
const RH_BRISA: ContextoRh = { papel: "rh", usuarioId: BRISA.rh, empresaId: BRISA.empresa };
const LOJA = "cccccccc-0000-4000-8000-000000000002";

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  await Promise.all([dono.connect(), admin.connect()]);
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("DELETE FROM cupom; DELETE FROM relatorio_mensal; DELETE FROM adesao_mensal; DELETE FROM mes_fechado");
  await dono.query("INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) VALUES ($1, $2, 'Centro', 'Santos', 'x')", [LOJA, MARCA]);
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.query("DELETE FROM mes_fechado");
  await Promise.all([dono.end(), admin.end()]);
});

/** Completa a empresa até `total` pessoas, com `ativas` contas ativadas. */
async function criarPessoas(empresa: string, total: number, ativas: number) {
  await dono.query("DELETE FROM colaborador WHERE empresa_id = $1", [empresa]);
  await dono.query(
    `INSERT INTO colaborador (empresa_id, email, cpf_hmac, situacao, termos_aceitos_em, termos_versao)
     SELECT $1::uuid, 'p' || n || '@teste.example', convert_to(gen_random_uuid()::text, 'UTF8'),
            CASE WHEN n <= $3 THEN 'ativo' ELSE 'convidado' END::situacao_colaborador,
            CASE WHEN n <= $3 THEN now() END, CASE WHEN n <= $3 THEN 'teste' END
       FROM generate_series(1, $2::int) n`,
    [empresa, total, ativas],
  );
}

/** As pessoas de número `de` a `ate` usam um cupom de R$ 1,00 de economia na categoria. */
async function usar(categoria: string, de: number, ate: number, quando = "2026-11-15T12:00:00Z", empresa = AURORA.empresa) {
  const oferta = await dono.query<{ id: string }>(
    `INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao)
     VALUES ($1, 'Promoção de teste', $2, 10, '2026-01-01', '2027-12-31', 1000, 9, 'publicada') RETURNING id`,
    [MARCA, categoria],
  );
  const id = oferta.rows[0]!.id;
  await dono.query("INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) VALUES ($1, $2, $3)", [id, LOJA, MARCA]);
  await dono.query(
    `INSERT INTO cupom (empresa_id, colaborador_id, oferta_id, codigo, desconto_percent, expira_em, situacao, usado_em, loja_id, economia_centavos)
     SELECT c.empresa_id, c.id, $2, gen_random_uuid()::text, 10, $5::timestamptz, 'usado', $5::timestamptz, $6, 100
       FROM colaborador c, generate_series($3::int, $4::int) n
      WHERE c.empresa_id = $1 AND c.email = 'p' || n || '@teste.example'`,
    [empresa, id, de, ate, quando, LOJA],
  );
}

const fechar = async (mes = "2026-11-01") =>
  (await admin.query<{ fechou: boolean }>("SELECT fechar_mes($1) AS fechou", [mes])).rows[0]!.fechou;
const linhas = async (contexto = RH) =>
  Object.fromEntries((await buscarPainel(contexto)).linhas.map(({ categoria, pessoas }) => [categoria, pessoas]));

it("fecha o mês com adesão e economia por categoria, e o total confere com os cupons", async () => {
  await criarPessoas(AURORA.empresa, 34, 24);
  await usar("mercado", 1, 12);
  await usar("lazer", 5, 24);
  expect(await fechar()).toBe(true);
  expect(await buscarPainel(RH)).toEqual({
    meses: ["2026-11"],
    mes: "2026-11",
    adesao: { elegiveis: 34, ativos: 24 },
    custo: null,
    linhas: [
      { categoria: "lazer", pessoas: 20, cupons: 20, economia: 2000 },
      { categoria: "mercado", pessoas: 12, cupons: 12, economia: 1200 },
    ],
    total: { cupons: 32, economia: 3200 },
  });
});

it("categorias pequenas são somadas em 'demais', contando cada pessoa uma vez", async () => {
  await criarPessoas(AURORA.empresa, 30, 30);
  await usar("mercado", 1, 20);
  await usar("lazer", 1, 6);
  await usar("moda", 5, 11);
  await fechar();
  expect(await linhas()).toEqual({ mercado: 20, demais: 11 });
  expect((await buscarPainel(RH)).total).toEqual({ cupons: 33, economia: 3300 });
});

it("se 'demais' não chega a 10 pessoas, a menor categoria visível entra junto e nada se deduz por subtração", async () => {
  await criarPessoas(AURORA.empresa, 40, 40);
  await usar("mercado", 1, 30);
  await usar("casa", 1, 12);
  await usar("saude", 1, 1);
  await fechar();
  expect(await linhas()).toEqual({ mercado: 30, demais: 12 });
  expect((await buscarPainel(RH)).total.cupons).toBe(43);
});

it("com menos de 10 pessoas usando cupom, nada é gravado", async () => {
  await criarPessoas(AURORA.empresa, 30, 9);
  await usar("mercado", 1, 9);
  await usar("lazer", 1, 9);
  await fechar();
  expect(await buscarPainel(RH)).toMatchObject({ linhas: [], adesao: { elegiveis: 30, ativos: null } });
});

it.each([
  [30, 9, null],
  [30, 10, 10],
  [30, 20, 20],
  [30, 21, null],
  [30, 30, null],
  [12, 6, null],
])("de %i pessoas, %i ativas: o RH vê %j", async (total, ativas, visto) => {
  await criarPessoas(AURORA.empresa, total, ativas);
  await fechar();
  expect((await buscarPainel(RH)).adesao).toEqual({ elegiveis: total, ativos: visto });
  const arquivo = await comContexto(RH, (banco) => montarRelatorio(banco, "2026-11"));
  expect(arquivo).toContain(`Contas ativadas;${visto ?? "não mostrado"}`);
});

it("empresa com menos de 10 pessoas não tem mês para ver", async () => {
  await criarPessoas(AURORA.empresa, 9, 9);
  await fechar();
  expect(await buscarPainel(RH)).toMatchObject({ meses: [], mes: null, adesao: null, linhas: [] });
});

it("o mês segue o horário de São Paulo", async () => {
  await criarPessoas(AURORA.empresa, 20, 20);
  await usar("mercado", 1, 10, "2026-12-01T02:59:59Z"); // 30/11, 23h59 em São Paulo
  await usar("lazer", 1, 10, "2026-12-01T03:00:00Z"); // já é dezembro
  await usar("moda", 1, 10, "2026-11-01T02:59:59Z"); // ainda é outubro
  await fechar();
  expect(await linhas()).toEqual({ mercado: 10 });
});

it("mês fechado não muda, nem fechando de novo; mês aberto não fecha", async () => {
  await criarPessoas(AURORA.empresa, 20, 20);
  await usar("mercado", 1, 10);
  await fechar();
  const antes = await buscarPainel(RH);
  await criarPessoas(BRISA.empresa, 15, 15);
  await dono.query("UPDATE colaborador SET situacao = 'desligado' WHERE empresa_id = $1", [AURORA.empresa]);
  expect(await fechar()).toBe(false);
  expect(await buscarPainel(RH)).toEqual(antes);

  const { rows } = await dono.query("SELECT date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date::text AS atual");
  await expect(fechar(rows[0].atual)).rejects.toThrow("mes_aberto");
  // Mês aberto ou inventado no endereço mostra o último fechado.
  expect((await buscarPainel(RH, "2099-01")).mes).toBe("2026-11");
  expect((await buscarPainel(RH, "x'; --")).mes).toBe("2026-11");
});

it("o arquivo traz os mesmos números do painel e só existe para mês fechado", async () => {
  await criarPessoas(AURORA.empresa, 30, 24);
  await usar("mercado", 1, 12);
  await usar("lazer", 5, 24);
  await fechar();
  const painel = await buscarPainel(RH, "2026-11");
  const arquivo = await comContexto(RH, (banco) => montarRelatorio(banco, "2026-11"));
  const numeros = arquivo!.split("\r\n").slice(7, -3).map((linha) => linha.split(";"));
  expect(numeros).toEqual(
    painel.linhas.map(({ categoria, pessoas, cupons, economia }) => [
      { mercado: "Mercado", lazer: "Lazer" }[categoria],
      String(pessoas),
      String(cupons),
      (economia / 100).toFixed(2).replace(".", ","),
    ]),
  );
  expect(arquivo).toContain("Total;;32;32,00");
  for (const mes of ["2026-12", "2026-10", "abc", ""]) {
    expect(await comContexto(RH, (banco) => montarRelatorio(banco, mes))).toBeNull();
  }
});

it("o custo é o preço vezes as pessoas no fechamento, e mudar o preço depois não altera o mês fechado", async () => {
  await criarPessoas(AURORA.empresa, 30, 24);
  await usar("mercado", 1, 24);
  await dono.query("UPDATE empresa SET preco_centavos = 5 WHERE id = $1", [AURORA.empresa]);
  await fechar();
  await dono.query("UPDATE empresa SET preco_centavos = 900 WHERE id = $1", [AURORA.empresa]);
  expect((await buscarPainel(RH)).custo).toBe(150);
  const arquivo = await comContexto(RH, (banco) => montarRelatorio(banco, "2026-11"));
  expect(arquivo).toContain("Custo do clube em reais;1,50\r\nEconomia declarada para cada R$ 1 pago;16,00");
  expect(arquivo).toContain("não são conferidos com a nota");
  // O funcionário lê a linha da própria empresa, mas não o preço.
  await expect(comContexto(PESSOA_AURORA, (banco) => banco.query("SELECT preco_centavos FROM empresa"))).rejects.toThrow(
    "permission denied",
  );
});

it("cada RH vê só a própria empresa, e o funcionário e o próprio RH não alcançam outra coisa", async () => {
  await criarPessoas(AURORA.empresa, 20, 20);
  await criarPessoas(BRISA.empresa, 15, 12);
  await usar("mercado", 1, 10);
  await usar("lazer", 1, 11, undefined, BRISA.empresa);
  await fechar();
  expect(await linhas()).toEqual({ mercado: 10 });
  expect(await linhas(RH_BRISA)).toEqual({ lazer: 11 });
  const consulta = "SELECT * FROM relatorio_mensal";
  expect((await comContexto(PESSOA_AURORA, (banco) => banco.query(consulta))).rows).toEqual([]);
  await expect(comContexto(RH, (banco) => banco.query("SELECT fechar_mes('2026-10-01')"))).rejects.toThrow("permission denied");
});
