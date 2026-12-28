import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { COLUNAS_DA_LISTA, type OfertaNaLista, type SituacaoDaOferta } from "./ofertas";

export type OfertaDaEquipe = OfertaNaLista & { marca: string; marcaAtiva: boolean; conferidaEm: Date | null };

/** Todas as promoções de todas as marcas, por marca. Mudança esperando aprovação aparece só na fila. */
export async function listarTodas(contexto: ContextoAdmin): Promise<OfertaDaEquipe[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<OfertaDaEquipe>(
      `SELECT ${COLUNAS_DA_LISTA}, m.nome AS marca, m.situacao = 'ativa' AS "marcaAtiva", ultima_conferencia(o.id) AS "conferidaEm"
         FROM oferta o JOIN marca m ON m.id = o.marca_id
        WHERE o.edicao_de IS NULL ORDER BY lower(m.nome), o.inicio DESC, o.titulo`,
    ),
  );
  return rows;
}

const MUDANCAS = {
  pausar: { de: ["publicada"], para: "pausada" },
  retomar: { de: ["pausada"], para: "publicada" },
  /** Não tem volta: o Parceiro pode retomar uma pausada, mas não uma encerrada. */
  encerrar: { de: ["publicada", "pausada"], para: "encerrada" },
} as const satisfies Record<string, { de: SituacaoDaOferta[]; para: SituacaoDaOferta }>;

export type MudancaDaEquipe = keyof typeof MUDANCAS;

export const mudancaConhecida = (texto: string): texto is MudancaDaEquipe => Object.hasOwn(MUDANCAS, texto);

/** Vale na hora para cupom novo; o que já foi gerado continua valendo. False se a situação já era outra. */
export async function mudarOferta(contexto: ContextoAdmin, ofertaId: string, mudanca: MudancaDaEquipe): Promise<boolean> {
  const { de, para } = MUDANCAS[mudanca];
  const { rowCount } = await comContexto(contexto, (banco) =>
    banco.query(
      `UPDATE oferta SET situacao = $3::situacao_oferta
        WHERE id::text = $1 AND situacao = ANY($2::situacao_oferta[]) AND fim > now()`,
      [ofertaId, de, para],
    ),
  );
  return rowCount === 1;
}
