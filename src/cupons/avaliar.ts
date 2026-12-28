import type { ContextoColaborador } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";

export type CupomAAvaliar = {
  id: string;
  titulo: string;
  marca: string;
  vencido: boolean;
  /** Null: a pessoa ainda não respondeu. */
  funcionou: boolean | null;
  /** A equipe já conferiu a recusa com a loja. */
  conferida: boolean;
  lojas: { id: string; nome: string }[];
};
export type CupomARepor = { ofertaId: string; titulo: string; marca: string };

/** Os que valem agora e os que venceram há até 7 dias sem uso no caixa. */
export async function listarAAvaliar(contexto: ContextoColaborador): Promise<CupomAAvaliar[]> {
  const { rows } = await comContexto(contexto, (banco) => banco.query<CupomAAvaliar>("SELECT * FROM cupons_a_avaliar()"));
  return rows;
}

/** Promoções já conferidas em que a pessoa pode pegar outro cupom no lugar do recusado. Uma vez em cada promoção. */
export async function listarARepor(contexto: ContextoColaborador): Promise<CupomARepor[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<CupomARepor>(`SELECT oferta_id AS "ofertaId", titulo, marca FROM cupons_a_repor()`),
  );
  return rows;
}

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Guarda se o cupom funcionou. A loja só vale na recusa, e é opcional. False se não dá mais para responder. */
export async function responderCupom(
  contexto: ContextoColaborador,
  cupomId: string,
  funcionou: boolean,
  lojaId = "",
): Promise<boolean> {
  if (!ID.test(cupomId)) return false;
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ ok: boolean }>("SELECT responder_cupom($1, $2, $3) AS ok", [cupomId, funcionou, ID.test(lojaId) ? lojaId : null]),
  );
  return rows[0]!.ok;
}
