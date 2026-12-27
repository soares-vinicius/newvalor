import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { semNulo } from "@/comum/texto";
import { COLUNAS_DA_LISTA, type ConteudoDaOferta, type OfertaNaLista } from "./ofertas";

export type OfertaEmAnalise = OfertaNaLista & {
  marca: string;
  envio: number;
  /** Como está a promoção no ar, quando o pedido é de mudança. */
  antes: (ConteudoDaOferta & { id: string }) | null;
};

/** Fila da equipe, da mais antiga para a mais nova. Marca inativa e mudança em promoção encerrada ficam de fora. */
export async function listarEmAnalise(contexto: ContextoAdmin): Promise<OfertaEmAnalise[]> {
  return comContexto(contexto, async (banco) => {
    const { rows } = await banco.query<Omit<OfertaEmAnalise, "antes"> & { edicaoDe: string | null }>(
      `SELECT ${COLUNAS_DA_LISTA}, o.envio, o.edicao_de AS "edicaoDe", m.nome AS marca
         FROM oferta o JOIN marca m ON m.id = o.marca_id LEFT JOIN oferta a ON a.id = o.edicao_de
        WHERE o.situacao = 'em_analise' AND m.situacao = 'ativa' AND a.situacao IS DISTINCT FROM 'encerrada'
        ORDER BY o.inicio, o.titulo`,
    );
    const { rows: noAr } = await banco.query<OfertaNaLista>(`SELECT ${COLUNAS_DA_LISTA} FROM oferta o WHERE o.id = ANY($1)`, [
      rows.flatMap(({ edicaoDe }) => edicaoDe ?? []),
    ]);
    return rows.map(({ edicaoDe, ...oferta }) => ({ ...oferta, antes: noAr.find(({ id }) => id === edicaoDe) ?? null }));
  });
}

/** "envio" é a versão que a pessoa leu. False se ela mudou, venceu ou já foi decidida. */
export async function aprovarOferta(contexto: ContextoAdmin, ofertaId: string, envio: number): Promise<boolean> {
  return comContexto(contexto, async (banco) => {
    const { rowCount } = await banco.query(
      `UPDATE oferta SET situacao = 'publicada', inicio = now()
        WHERE id::text = $1 AND envio = $2 AND situacao = 'em_analise' AND edicao_de IS NULL AND fim > now()`,
      [semNulo(ofertaId), envio],
    );
    if (rowCount === 1) return true;
    const { rows } = await banco.query<{ id: string }>(
      "SELECT id FROM oferta WHERE id::text = $1 AND edicao_de IS NOT NULL",
      [semNulo(ofertaId)],
    );
    if (!rows[0]) return false;
    const aplicada = await banco.query<{ ok: boolean }>("SELECT aplicar_edicao($1, $2) AS ok", [rows[0].id, envio]);
    return aplicada.rows[0]!.ok;
  });
}

export type ResultadoDaDevolucao = "devolvida" | "sem_motivo" | "indisponivel";

export async function devolverOferta(
  contexto: ContextoAdmin,
  ofertaId: string,
  envio: number,
  motivoDigitado: string,
): Promise<ResultadoDaDevolucao> {
  const motivo = motivoDigitado.trim();
  if (!motivo || motivo.length > 500) return "sem_motivo";
  const { rowCount } = await comContexto(contexto, (banco) =>
    banco.query(
      `UPDATE oferta SET situacao = 'devolvida', motivo_devolucao = $3
        WHERE id::text = $1 AND envio = $2 AND situacao = 'em_analise'`,
      [ofertaId, envio, motivo],
    ),
  );
  return rowCount === 1 ? "devolvida" : "indisponivel";
}
