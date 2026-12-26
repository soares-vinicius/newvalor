import type { PoolClient } from "pg";
import type { ContextoParceiro } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { semNulo } from "@/comum/texto";
import { validarOferta, type CamposDaOferta, type ErrosDaOferta, type OfertaValida } from "./validar";

export type SituacaoDaOferta = "em_analise" | "devolvida" | "publicada" | "pausada" | "encerrada";
export type OfertaNaLista = {
  id: string;
  titulo: string;
  categoria: string;
  desconto: number;
  fim: Date;
  vencida: boolean;
  limiteTotal: number;
  limitePorPessoa: number;
  situacao: SituacaoDaOferta;
  motivo: string | null;
  lojas: string[];
};
export type ResultadoDoEnvio = { ok: true } | { ok: false; erros: ErrosDaOferta } | { ok: false; indisponivel: true };

/** Colunas de OfertaNaLista, para consultas em que a oferta se chama "o". */
export const COLUNAS_DA_LISTA = `
  o.id, o.titulo, o.categoria, o.desconto_percent AS desconto, o.fim, o.fim <= now() AS vencida,
  o.limite_total AS "limiteTotal", o.limite_por_pessoa AS "limitePorPessoa",
  o.situacao, o.motivo_devolucao AS motivo,
  ARRAY(SELECT l.nome || ', ' || l.cidade FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
         WHERE ol.oferta_id = o.id ORDER BY l.cidade, l.nome) AS lojas`;

/** A promoção vale até o último segundo do dia escolhido, em São Paulo. */
const FIM_DO_DIA = (parametro: string) =>
  `((${parametro}::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo') - interval '1 second'`;

const valores = (oferta: OfertaValida) => [
  oferta.titulo,
  oferta.categoria,
  oferta.desconto,
  oferta.validade,
  oferta.limiteTotal,
  oferta.limitePorPessoa,
];

export async function listarOfertas(contexto: ContextoParceiro): Promise<OfertaNaLista[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<OfertaNaLista>(
      `SELECT ${COLUNAS_DA_LISTA} FROM oferta o WHERE o.marca_id = ctx_marca() ORDER BY o.inicio DESC, o.titulo`,
    ),
  );
  return rows;
}

/** Cria a promoção e envia para a equipe. Ela só aparece depois de aprovada. */
export async function enviarOferta(
  contexto: ContextoParceiro,
  digitado: CamposDaOferta,
  lojas: string[],
): Promise<ResultadoDoEnvio> {
  return conferirEGravar(contexto, digitado, lojas, async (banco, oferta) => {
    const { rows } = await banco.query<{ id: string }>(
      `INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa)
       VALUES (ctx_marca(), $1, $2, $3, now(), ${FIM_DO_DIA("$4")}, $5, $6) RETURNING id`,
      valores(oferta),
    );
    return rows[0]!.id;
  });
}

/** Corrige uma promoção devolvida e envia de novo. Em qualquer outra situação, nada muda. */
export async function reenviarOferta(
  contexto: ContextoParceiro,
  ofertaId: string,
  digitado: CamposDaOferta,
  lojas: string[],
): Promise<ResultadoDoEnvio> {
  return conferirEGravar(contexto, digitado, lojas, async (banco, oferta) => {
    const { rows } = await banco.query<{ id: string }>(
      `UPDATE oferta SET titulo = $1, categoria = $2, desconto_percent = $3, fim = ${FIM_DO_DIA("$4")},
              limite_total = $5, limite_por_pessoa = $6,
              situacao = 'em_analise', motivo_devolucao = NULL, envio = envio + 1
        WHERE marca_id = ctx_marca() AND id::text = $7 AND situacao = 'devolvida' RETURNING id`,
      [...valores(oferta), ofertaId],
    );
    if (!rows[0]) return null;
    await banco.query("DELETE FROM oferta_loja WHERE marca_id = ctx_marca() AND oferta_id = $1", [rows[0].id]);
    return rows[0].id;
  });
}

async function conferirEGravar(
  contexto: ContextoParceiro,
  digitado: CamposDaOferta,
  lojas: string[],
  gravar: (banco: PoolClient, oferta: OfertaValida) => Promise<string | null>,
): Promise<ResultadoDoEnvio> {
  const conferida = validarOferta(digitado);
  const escolhidas = [...new Set(lojas.map(semNulo))];
  return comContexto(contexto, async (banco) => {
    const { rows } = await banco.query<{ id: string }>(
      "SELECT id FROM loja WHERE marca_id = ctx_marca() AND id::text = ANY($1)",
      [escolhidas],
    );
    const lojasValidas = rows.length > 0 && rows.length === escolhidas.length;
    if (!conferida.ok || !lojasValidas) {
      const erros = conferida.ok ? {} : conferida.erros;
      return { ok: false, erros: { ...erros, ...(!lojasValidas && { lojas: "invalido" }) } };
    }
    const ofertaId = await gravar(banco, conferida.oferta);
    if (!ofertaId) return { ok: false, indisponivel: true };
    await banco.query(
      "INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) SELECT $1, unnest($2::uuid[]), ctx_marca()",
      [ofertaId, rows.map(({ id }) => id)],
    );
    return { ok: true };
  });
}

export type OfertaParaCorrigir = { campos: CamposDaOferta; lojas: string[]; motivo: string };

/** Null se não é desta marca ou se não foi devolvida. */
export async function buscarDevolvida(contexto: ContextoParceiro, ofertaId: string): Promise<OfertaParaCorrigir | null> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<CamposDaOferta & { lojas: string[]; motivo: string }>(
      `SELECT titulo, categoria, desconto_percent::text AS desconto,
              to_char(fim AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD') AS validade,
              limite_total::text AS "limiteTotal", limite_por_pessoa::text AS "limitePorPessoa",
              motivo_devolucao AS motivo,
              ARRAY(SELECT loja_id::text FROM oferta_loja WHERE oferta_id = o.id) AS lojas
         FROM oferta o WHERE marca_id = ctx_marca() AND id::text = $1 AND situacao = 'devolvida'`,
      [semNulo(ofertaId)],
    ),
  );
  if (!rows[0]) return null;
  const { lojas, motivo, ...campos } = rows[0];
  return { campos, lojas, motivo };
}

/** Pausar esconde na hora e impede cupom novo; o que já foi gerado continua valendo. False se não mudou nada. */
export async function pausarOferta(contexto: ContextoParceiro, ofertaId: string): Promise<boolean> {
  return trocarSituacao(contexto, ofertaId, "publicada", "pausada");
}

export async function retomarOferta(contexto: ContextoParceiro, ofertaId: string): Promise<boolean> {
  return trocarSituacao(contexto, ofertaId, "pausada", "publicada");
}

async function trocarSituacao(contexto: ContextoParceiro, ofertaId: string, de: SituacaoDaOferta, para: SituacaoDaOferta) {
  const { rowCount } = await comContexto(contexto, (banco) =>
    banco.query(
      `UPDATE oferta SET situacao = $3
        WHERE marca_id = ctx_marca() AND id::text = $1 AND situacao = $2 AND fim > now()`,
      [ofertaId, de, para],
    ),
  );
  return rowCount === 1;
}
