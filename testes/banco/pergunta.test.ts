import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import type { ContextoColaborador } from "../../src/acesso/contexto";
import { encerrarBanco } from "../../src/banco/conexao";
import { responder } from "../../src/pergunta/responder";
import { apagarDados, AURORA, BRISA, criarDados, MARCA } from "./dados";

const pessoa = ({ empresa, colaborador }: typeof AURORA): ContextoColaborador => ({
  papel: "colaborador",
  usuarioId: colaborador,
  empresaId: empresa,
  colaboradorId: colaborador,
  termosAceitos: true,
});
const PESSOA_AURORA = pessoa(AURORA);
const PESSOA_BRISA = pessoa(BRISA);

const dono = new pg.Client({ connectionString: inject("urlDono") });

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("DELETE FROM cupom; DELETE FROM oferta");
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

async function criar(titulo: string, categoria: string, cidade: string, preco: number | null) {
  const { rows } = await dono.query<{ id: string }>(
    `WITH o AS (
       INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao, preco_inicial_centavos)
       VALUES ($1, $2, $3, 10, now() - interval '1 day', now() + interval '1 day', 5, 1, 'publicada', $5) RETURNING id
     ), l AS (
       INSERT INTO loja (marca_id, nome, cidade, codigo_hash) VALUES ($1, 'Loja ' || $2, $4, $2) RETURNING id
     )
     INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) SELECT o.id, l.id, $1 FROM o, l RETURNING oferta_id AS id`,
    [MARCA, titulo, categoria, cidade, preco],
  );
  return rows[0]!.id;
}
const perguntar = async (pergunta: string, perto?: string[]) => {
  const resposta = await responder(PESSOA_AURORA, pergunta, perto);
  if (resposta.tipo !== "promocoes") return resposta;
  return {
    titulos: resposta.ofertas.map(({ titulo }) => titulo),
    semPreco: resposta.semPreco,
    parecidas: resposta.parecidas?.ofertas.map(({ titulo }) => titulo),
  };
};

it("perto e até um valor: pede as cidades, respeita o preço e conta as que não informam", async () => {
  await criar("Prato do dia", "alimentacao", "Santos", 29_90);
  await criar("Jantar completo", "alimentacao", "Santos", 50_01);
  await criar("Sem preço", "alimentacao", "Santos", null);
  await criar("Longe", "alimentacao", "Campinas", 10_00);
  const pergunta = "O que vale perto de mim por até R$ 50?";

  const local = await responder(PESSOA_AURORA, pergunta);
  expect(local).toMatchObject({ tipo: "local", lugares: [{ cidade: "Campinas" }, { cidade: "Santos" }] });
  expect(await perguntar(pergunta, ["Santos"])).toEqual({ titulos: ["Prato do dia"], semPreco: 1, parecidas: undefined });
});

it("ordena pelo menor preço, com as sem preço no fim", async () => {
  await criar("Caro", "lazer", "Santos", 90_00);
  await criar("Sem preço", "lazer", "Santos", null);
  await criar("Barato", "lazer", "Santos", 15_00);
  expect(await perguntar("lazer mais barato")).toMatchObject({ titulos: ["Barato", "Caro", "Sem preço"] });
});

it("sem resultado, mostra o mais parecido: a categoria, depois sem o preço, depois em outra cidade", async () => {
  await criar("Massa fresca", "alimentacao", "Santos", 80_00);
  expect(await perguntar("pizza em Santos")).toMatchObject({ titulos: [], parecidas: ["Massa fresca"] });
  expect(await perguntar("restaurante em Santos até R$ 20")).toMatchObject({ titulos: [], semPreco: 0, parecidas: ["Massa fresca"] });
  expect(await perguntar("restaurante em Manaus")).toMatchObject({ titulos: [], parecidas: ["Massa fresca"] });
  expect(await perguntar("tapete voador")).toEqual({ titulos: [], semPreco: 0, parecidas: undefined });
});

it("economia e cupons são só da própria pessoa", async () => {
  const oferta = await criar("Prato do dia", "alimentacao", "Santos", null);
  await dono.query(
    `INSERT INTO cupom (empresa_id, colaborador_id, oferta_id, codigo, desconto_percent, situacao, expira_em, usado_em, loja_id, economia_centavos)
     SELECT c.empresa_id, c.id, $1, c.id || v.situacao, 10, v.situacao::situacao_cupom, now() + interval '1 day',
            CASE WHEN v.situacao = 'usado' THEN now() END, CASE WHEN v.situacao = 'usado' THEN (SELECT loja_id FROM oferta_loja WHERE oferta_id = $1) END,
            CASE WHEN v.situacao = 'usado' THEN 1234 END
       FROM colaborador c, (VALUES ('usado'), ('gerado')) v (situacao) WHERE c.id = $2`,
    [oferta, PESSOA_AURORA.colaboradorId],
  );
  expect(await perguntar("Quanto eu já economizei?")).toEqual({ tipo: "economia", total: 12_34 });
  expect(await perguntar("Quais são os meus cupons?")).toEqual({ tipo: "cupons", total: 1 });
  expect(await responder(PESSOA_BRISA, "Quanto eu já economizei?")).toEqual({ tipo: "economia", total: 0 });
  expect(await responder(PESSOA_BRISA, "Quais são os meus cupons?")).toEqual({ tipo: "cupons", total: 0 });
});
