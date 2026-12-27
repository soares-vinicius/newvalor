import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { buscarCondicoes, buscarOfertas, type Filtro } from "../../src/ofertas/buscar";
import { apagarDados, criarDados, MARCA, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const INATIVA = "cccccccc-0000-4000-8000-000000000009";

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query(`DELETE FROM cupom; DELETE FROM oferta;
    INSERT INTO marca (id, nome, situacao) VALUES ('${INATIVA}', 'Marca Inativa', 'inativa')`);
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

type Nova = { titulo: string; categoria?: string; cidades?: string[]; marca?: string; mudanca?: string };

/** Cria a promoção já publicada, com uma loja por cidade. "mudanca" altera a linha depois. */
async function criar({ titulo, categoria = "mercado", cidades = ["Santos"], marca = MARCA, mudanca }: Nova) {
  const { rows } = await dono.query<{ id: string }>(
    `INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao)
     VALUES ($1, $2, $3, 10, now() - interval '1 day', now() + interval '1 day', 5, 1, 'publicada') RETURNING id`,
    [marca, titulo, categoria],
  );
  const id = rows[0]!.id;
  await dono.query(
    `WITH l AS (INSERT INTO loja (marca_id, nome, cidade, codigo_hash)
                SELECT $2, 'Loja ' || n || $1::text, c, $1::text || n FROM unnest($3::text[]) WITH ORDINALITY x (c, n) RETURNING id)
     INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) SELECT $1::uuid, l.id, $2 FROM l`,
    [id, marca, cidades],
  );
  if (mudanca) await dono.query(`UPDATE oferta SET ${mudanca} WHERE id = $1`, [id]);
  return id;
}
const titulos = async (filtro: Filtro = {}, contexto = PESSOA_AURORA) =>
  (await buscarOfertas(contexto, filtro)).ofertas.map(({ titulo }) => titulo).sort();

it("só mostra promoção válida, e o RH vê as mesmas que o funcionário", async () => {
  await criar({ titulo: "Válida", cidades: ["Santos", "santos", "Campinas"] });
  await criar({ titulo: "Vencida", mudanca: "fim = now() - interval '1 second'" });
  await criar({ titulo: "Futura", mudanca: "inicio = now() + interval '1 hour'" });
  await criar({ titulo: "Esgotada", mudanca: "emitidos = limite_total" });
  await criar({ titulo: "Pausada", mudanca: "situacao = 'pausada'" });
  await criar({ titulo: "Em análise", mudanca: "situacao = 'em_analise'", cidades: ["Cidade Oculta"] });
  await criar({ titulo: "De marca inativa", marca: INATIVA });

  const daPessoa = await buscarOfertas(PESSOA_AURORA, {});
  expect(daPessoa).toMatchObject({ total: 1, cidades: ["Campinas", expect.stringMatching(/^santos$/i)], alternativas: [] });
  expect(daPessoa.ofertas).toEqual([
    expect.objectContaining({ titulo: "Válida", marca: "Mercado Exemplo", desconto: 10, categoria: "mercado" }),
  ]);
  expect(daPessoa.ofertas[0]!.cidades).toHaveLength(2);
  expect(await buscarOfertas(RH_AURORA, {})).toEqual(daPessoa);
});

it("as condições trazem desconto, validade, limite e todas as lojas", async () => {
  const id = await criar({ titulo: "Válida", cidades: ["Santos", "Campinas"], mudanca: "limite_por_pessoa = 3" });
  const condicoes = await buscarCondicoes(PESSOA_AURORA, id);
  expect(condicoes).toMatchObject({ titulo: "Válida", marca: "Mercado Exemplo", desconto: 10, limitePorPessoa: 3 });
  expect(condicoes!.fim).toBeInstanceOf(Date);
  expect(condicoes!.lojas.map(({ cidade }) => cidade)).toEqual(["Campinas", "Santos"]);
  expect(await buscarCondicoes(RH_AURORA, id)).toEqual(condicoes);
});

it("promoção que não dá para usar não mostra condições", async () => {
  for (const mudanca of ["situacao = 'pausada'", "situacao = 'em_analise'", "emitidos = limite_total", "fim = now() - interval '1 second'"]) {
    const id = await criar({ titulo: mudanca, mudanca });
    expect(await buscarCondicoes(PESSOA_AURORA, id), mudanca).toBeNull();
  }
  expect(await buscarCondicoes(PESSOA_AURORA, "qualquer coisa")).toBeNull();
});

it("o RH vê, mas o banco não deixa gerar cupom", async () => {
  const id = await criar({ titulo: "Válida" });
  const gerar = comContexto(RH_AURORA, (banco) => banco.query("SELECT gerar_cupom($1)", [id]));
  await expect(gerar).rejects.toThrow("colaborador_sem_acesso");
  expect((await dono.query("SELECT 1 FROM cupom")).rows).toEqual([]);
});

it("filtra por categoria e por cidade, sem diferenciar maiúsculas", async () => {
  await criar({ titulo: "A", categoria: "mercado", cidades: ["Santos"] });
  await criar({ titulo: "B", categoria: "moda", cidades: ["Santos", "Campinas"] });
  await criar({ titulo: "C", categoria: "moda", cidades: ["Campinas"] });
  expect(await titulos({ categoria: "moda" })).toEqual(["B", "C"]);
  expect(await titulos({ cidade: " santos " })).toEqual(["A", "B"]);
  expect(await titulos({ categoria: "moda", cidade: "Santos" })).toEqual(["B"]);
  expect(await titulos({ categoria: "não existe" })).toEqual(["A", "B", "C"]);
});

it("perto da pessoa: só as cidades próximas, da mais próxima para a mais distante", async () => {
  await criar({ titulo: "Longe", cidades: ["Manaus"] });
  await criar({ titulo: "Segunda", cidades: ["Campinas"] });
  await criar({ titulo: "Primeira", cidades: ["Campinas", "Manaus", "Santos"] });
  await criar({ titulo: "Também segunda", categoria: "moda", cidades: ["Campinas"] });
  const perto = ["santos", "Campinas"];
  const { ofertas, total, filtro } = await buscarOfertas(PESSOA_AURORA, { perto });
  expect({ total, filtro }).toEqual({ total: 3, filtro: { perto } });
  expect(ofertas[0]).toMatchObject({ titulo: "Primeira", cidades: ["Santos", "Campinas", "Manaus"] });
  expect(await titulos({ perto, categoria: "moda" })).toEqual(["Também segunda"]);
  // A cidade escolhida na lista vale mais, e lista vazia é o mesmo que não filtrar.
  expect(await titulos({ perto, cidade: "Manaus" })).toEqual(["Longe", "Primeira"]);
  expect(await titulos({ perto: ["", "\0"] })).toHaveLength(4);

  const vazia = await buscarOfertas(PESSOA_AURORA, { perto: ["Santos"], categoria: "moda" });
  expect(vazia.alternativas).toEqual([{ perto: ["Santos"], total: 1 }, { categoria: "moda", total: 1 }, { total: 4 }]);
});

it("busca vazia sugere só o que tem resultado", async () => {
  await criar({ titulo: "A", categoria: "mercado", cidades: ["Santos"] });
  await criar({ titulo: "B", categoria: "moda", cidades: ["Campinas"] });
  const vazia = await buscarOfertas(PESSOA_AURORA, { categoria: "moda", cidade: "Santos" });
  expect(vazia).toMatchObject({ total: 0, ofertas: [] });
  expect(vazia.alternativas).toEqual([{ cidade: "Santos", total: 1 }, { categoria: "moda", total: 1 }, { total: 2 }]);

  expect((await buscarOfertas(PESSOA_AURORA, { categoria: "lazer", cidade: "Santos" })).alternativas).toEqual([
    { cidade: "Santos", total: 1 },
    { total: 2 },
  ]);
  await dono.query("DELETE FROM oferta_loja; DELETE FROM oferta");
  expect((await buscarOfertas(PESSOA_AURORA, { categoria: "moda" })).alternativas).toEqual([]);
});

it("com 500 promoções, responde em até 1 segundo e pagina sem repetir", async () => {
  await dono.query(`
    INSERT INTO loja (marca_id, nome, cidade, codigo_hash)
      SELECT '${MARCA}', 'Loja ' || n, 'Cidade ' || n % 40, 'h' || n FROM generate_series(1, 200) n;
    INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao)
      SELECT '${MARCA}', 'Oferta ' || n, CASE n % 2 WHEN 0 THEN 'moda' ELSE 'mercado' END, 10,
             now() - interval '1 day', now() + interval '1 day', 5, 1, 'publicada' FROM generate_series(1, 500) n;
    INSERT INTO oferta_loja SELECT o.id, l.id, o.marca_id FROM oferta o, loja l`);

  const comeco = performance.now();
  const primeira = await buscarOfertas(PESSOA_AURORA, { categoria: "moda", cidade: "Cidade 7" });
  expect(performance.now() - comeco).toBeLessThan(1000);
  expect(primeira).toMatchObject({ total: 250 });
  expect(primeira.cidades).toHaveLength(40);

  const ids = new Set<string>();
  for (let deslocamento = 0; deslocamento < 500; deslocamento += 100) {
    const { ofertas } = await buscarOfertas(PESSOA_AURORA, {}, { limite: 100, deslocamento });
    ofertas.forEach(({ id }) => ids.add(id));
  }
  expect(ids.size).toBe(500);
});

it("caractere nulo no filtro ou no endereço não derruba a busca", async () => {
  expect(await buscarOfertas(PESSOA_AURORA, { cidade: "\0" })).toEqual(await buscarOfertas(PESSOA_AURORA, {}));
  expect(await buscarCondicoes(PESSOA_AURORA, "\0")).toBeNull();
});
