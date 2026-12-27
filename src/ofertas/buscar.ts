import type { PoolClient } from "pg";
import type { ContextoDeEmpresa } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { semNulo } from "@/comum/texto";
import { CATEGORIAS } from "./categorias";

/** "perto" traz as cidades próximas da pessoa, da mais próxima para a mais distante. Com "cidade", é ignorado. */
export type Filtro = { categoria?: string; cidade?: string; perto?: string[] };
export type OfertaNoCatalogo = {
  id: string;
  titulo: string;
  marca: string;
  categoria: string;
  desconto: number;
  fim: Date;
  cidades: string[];
};
export type Alternativa = Filtro & { total: number };
export type Catalogo = {
  /** O filtro usado de fato: categoria que não existe é ignorada. */
  filtro: Filtro;
  ofertas: OfertaNoCatalogo[];
  total: number;
  /** Cidades com alguma promoção válida, para montar o filtro. */
  cidades: string[];
  /** Só quando nada foi encontrado: buscas parecidas que têm resultado. */
  alternativas: Alternativa[];
};

/**
 * Só a promoção que ainda dá para usar. Marca ativa e aprovação já vêm da regra do banco,
 * e a situação se repete aqui para a consulta não depender só dela.
 */
const VALIDAS = `
  FROM oferta o JOIN marca m ON m.id = o.marca_id
 WHERE o.situacao = 'publicada' AND now() BETWEEN o.inicio AND o.fim AND o.emitidos < o.limite_total`;

const COM_FILTRO = `${VALIDAS}
   AND ($1::text IS NULL OR o.categoria = $1)
   AND ($2::text[] IS NULL OR EXISTS (
         SELECT 1 FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
          WHERE ol.oferta_id = o.id AND lower(l.cidade) IN (SELECT lower(c) FROM unnest($2::text[]) c)))`;

/** Posição da cidade pedida mais próxima. Sem filtro de lugar, é igual para todas. */
const MAIS_PERTO = `(
  SELECT min(p.posicao) FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
    JOIN unnest($2::text[]) WITH ORDINALITY p (cidade, posicao) ON lower(p.cidade) = lower(l.cidade)
   WHERE ol.oferta_id = o.id)`;

/** Mais cidades do que isso, só em pedido montado à mão. */
const MAXIMO_DE_CIDADES = 100;

export async function buscarOfertas(
  contexto: ContextoDeEmpresa,
  pedido: Filtro,
  { limite = 20, deslocamento = 0 } = {},
): Promise<Catalogo> {
  const categoria = CATEGORIAS.find(({ valor }) => valor === pedido.categoria)?.valor;
  const cidade = semNulo(pedido.cidade ?? "").trim() || undefined;
  const perto = cidade ? [] : limparCidades(pedido.perto ?? []);
  const filtro: Filtro = { ...(categoria && { categoria }), ...(cidade && { cidade }), ...(perto.length > 0 && { perto }) };

  return comContexto(contexto, async (banco) => {
    const total = await contar(banco, filtro);
    const { rows: ofertas } = await banco.query<OfertaNoCatalogo>(
      `SELECT o.id, o.titulo, m.nome AS marca, o.categoria, o.desconto_percent AS desconto, o.fim,
              ARRAY(SELECT min(l.cidade) FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
                     WHERE ol.oferta_id = o.id GROUP BY lower(l.cidade) ORDER BY 1) AS cidades
       ${COM_FILTRO}
       ORDER BY ${MAIS_PERTO}, o.inicio DESC, o.id LIMIT $3 OFFSET $4`,
      [...parametros(filtro), limite, deslocamento],
    );
    const { rows: cidades } = await banco.query<{ cidade: string }>(
      `SELECT min(l.cidade) AS cidade FROM loja l JOIN oferta_loja ol ON ol.loja_id = l.id
        WHERE ol.oferta_id IN (SELECT o.id ${VALIDAS}) GROUP BY lower(l.cidade) ORDER BY 1`,
    );
    return {
      filtro,
      ofertas: ofertas.map((oferta) => ({ ...oferta, cidades: proximasPrimeiro(oferta.cidades, perto) })),
      total,
      cidades: cidades.map((linha) => linha.cidade),
      alternativas: total === 0 ? await sugerir(banco, filtro) : [],
    };
  });
}

export type LojaDaOferta = { id: string; nome: string; cidade: string };
export type CondicoesDaOferta = Omit<OfertaNoCatalogo, "cidades"> & { limitePorPessoa: number; lojas: LojaDaOferta[] };

/** O que a pessoa precisa saber antes de gerar o cupom. Null se a promoção não existe ou não dá mais para usar. */
export async function buscarCondicoes(contexto: ContextoDeEmpresa, ofertaId: string): Promise<CondicoesDaOferta | null> {
  return comContexto(contexto, async (banco) => {
    const { rows } = await banco.query<Omit<CondicoesDaOferta, "lojas">>(
      `SELECT o.id, o.titulo, m.nome AS marca, o.categoria, o.desconto_percent AS desconto, o.fim,
              o.limite_por_pessoa AS "limitePorPessoa"
       ${VALIDAS} AND o.id::text = $1`,
      [semNulo(ofertaId)],
    );
    if (!rows[0]) return null;
    const { rows: lojas } = await banco.query<LojaDaOferta>(
      `SELECT l.id, l.nome, l.cidade FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
        WHERE ol.oferta_id = $1 ORDER BY lower(l.cidade), lower(l.nome)`,
      [rows[0].id],
    );
    return { ...rows[0], lojas };
  });
}

function limparCidades(cidades: string[]): string[] {
  return cidades
    .map((cidade) => semNulo(cidade).trim())
    .filter(Boolean)
    .slice(0, MAXIMO_DE_CIDADES);
}

/** O cartão mostra só as primeiras cidades: as próximas da pessoa vêm antes. */
function proximasPrimeiro(cidades: string[], perto: string[]): string[] {
  const ordem = perto.map((cidade) => cidade.toLowerCase());
  const proximas = cidades.filter((cidade) => ordem.includes(cidade.toLowerCase()));
  proximas.sort((a, b) => ordem.indexOf(a.toLowerCase()) - ordem.indexOf(b.toLowerCase()));
  return [...proximas, ...cidades.filter((cidade) => !proximas.includes(cidade))];
}

/** Os valores de $1 e $2 em COM_FILTRO. */
function parametros({ categoria, cidade, perto }: Filtro) {
  return [categoria ?? null, cidade ? [cidade] : (perto ?? null)];
}

async function contar(banco: PoolClient, filtro: Filtro): Promise<number> {
  const { rows } = await banco.query<{ total: number }>(`SELECT count(*)::int AS total ${COM_FILTRO}`, parametros(filtro));
  return rows[0]!.total;
}

/** Afrouxa um filtro por vez; por último, sem filtro nenhum. */
async function sugerir(banco: PoolClient, { categoria, ...lugar }: Filtro): Promise<Alternativa[]> {
  const tentativas: Filtro[] = [];
  const temLugar = Boolean(lugar.cidade || lugar.perto);
  if (categoria && temLugar) tentativas.push(lugar, { categoria });
  if (categoria || temLugar) tentativas.push({});
  const alternativas: Alternativa[] = [];
  for (const tentativa of tentativas) {
    const total = await contar(banco, tentativa);
    if (total > 0) alternativas.push({ ...tentativa, total });
  }
  return alternativas;
}
