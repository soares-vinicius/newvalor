import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { COLUNAS_DA_LISTA, type OfertaNaLista } from "./ofertas";

export type OfertaEmAnalise = OfertaNaLista & { marca: string; envio: number };

/** Fila da equipe, da mais antiga para a mais nova. Marca inativa fica de fora. */
export async function listarEmAnalise(contexto: ContextoAdmin): Promise<OfertaEmAnalise[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<OfertaEmAnalise>(
      `SELECT ${COLUNAS_DA_LISTA}, o.envio, m.nome AS marca
         FROM oferta o JOIN marca m ON m.id = o.marca_id
        WHERE o.situacao = 'em_analise' AND m.situacao = 'ativa' ORDER BY o.inicio, o.titulo`,
    ),
  );
  return rows;
}

/** "envio" é a versão que a pessoa leu. False se ela mudou, venceu ou já foi decidida. */
export async function aprovarOferta(contexto: ContextoAdmin, ofertaId: string, envio: number): Promise<boolean> {
  const { rowCount } = await comContexto(contexto, (banco) =>
    banco.query(
      `UPDATE oferta SET situacao = 'publicada', inicio = now()
        WHERE id::text = $1 AND envio = $2 AND situacao = 'em_analise' AND fim > now()`,
      [ofertaId, envio],
    ),
  );
  return rowCount === 1;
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
