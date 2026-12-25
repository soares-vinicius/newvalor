import type { PoolClient } from "pg";
import type { ContextoDeEmpresa } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { CATEGORIAS } from "./categorias";

export type Filtro = { categoria?: string; cidade?: string };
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
   AND ($2::text IS NULL OR EXISTS (
         SELECT 1 FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
          WHERE ol.oferta_id = o.id AND lower(l.cidade) = lower($2)))`;

export async function buscarOfertas(
  contexto: ContextoDeEmpresa,
  pedido: Filtro,
  { limite = 20, deslocamento = 0 } = {},
): Promise<Catalogo> {
  const categoria = CATEGORIAS.find(({ valor }) => valor === pedido.categoria)?.valor;
  const cidade = pedido.cidade?.trim() || undefined;
  const filtro: Filtro = { ...(categoria && { categoria }), ...(cidade && { cidade }) };

  return comContexto(contexto, async (banco) => {
    const total = await contar(banco, filtro);
    const { rows: ofertas } = await banco.query<OfertaNoCatalogo>(
      `SELECT o.id, o.titulo, m.nome AS marca, o.categoria, o.desconto_percent AS desconto, o.fim,
              ARRAY(SELECT min(l.cidade) FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
                     WHERE ol.oferta_id = o.id GROUP BY lower(l.cidade) ORDER BY 1) AS cidades
       ${COM_FILTRO}
       ORDER BY o.inicio DESC, o.id LIMIT $3 OFFSET $4`,
      [categoria ?? null, cidade ?? null, limite, deslocamento],
    );
    const { rows: cidades } = await banco.query<{ cidade: string }>(
      `SELECT min(l.cidade) AS cidade FROM loja l JOIN oferta_loja ol ON ol.loja_id = l.id
        WHERE ol.oferta_id IN (SELECT o.id ${VALIDAS}) GROUP BY lower(l.cidade) ORDER BY 1`,
    );
    return {
      filtro,
      ofertas,
      total,
      cidades: cidades.map((linha) => linha.cidade),
      alternativas: total === 0 ? await sugerir(banco, filtro) : [],
    };
  });
}

async function contar(banco: PoolClient, { categoria, cidade }: Filtro): Promise<number> {
  const { rows } = await banco.query<{ total: number }>(`SELECT count(*)::int AS total ${COM_FILTRO}`, [
    categoria ?? null,
    cidade ?? null,
  ]);
  return rows[0]!.total;
}

/** Afrouxa um filtro por vez; por último, sem filtro nenhum. */
async function sugerir(banco: PoolClient, { categoria, cidade }: Filtro): Promise<Alternativa[]> {
  const tentativas: Filtro[] = [];
  if (categoria && cidade) tentativas.push({ cidade }, { categoria });
  if (categoria || cidade) tentativas.push({});
  const alternativas: Alternativa[] = [];
  for (const tentativa of tentativas) {
    const total = await contar(banco, tentativa);
    if (total > 0) alternativas.push({ ...tentativa, total });
  }
  return alternativas;
}
