import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";

/** Promoção com cupom recusado que a equipe ainda não conferiu. Traz só contagens: nunca quem avisou. */
export type OfertaComRecusas = {
  id: string;
  titulo: string;
  marca: string;
  suspensa: boolean;
  pessoas: number;
  ultima: Date | null;
  lojas: { nome: string; recusas: number }[];
};

/** As que estão fora do ar vêm primeiro; depois, as que esperam há mais tempo. */
export async function listarRecusas(contexto: ContextoAdmin): Promise<OfertaComRecusas[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<OfertaComRecusas>("SELECT oferta_id AS id, titulo, marca, suspensa, pessoas, ultima, lojas FROM recusas_abertas()"),
  );
  return rows;
}

/** A equipe falou com a loja: a promoção ganha a data, volta ao ar e libera outro cupom a quem teve recusa. False se já acabou. */
export async function conferirOferta(contexto: ContextoAdmin, ofertaId: string): Promise<boolean> {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(ofertaId)) return false;
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ ok: boolean }>("SELECT conferir_oferta($1) AS ok", [ofertaId]),
  );
  return rows[0]!.ok;
}
