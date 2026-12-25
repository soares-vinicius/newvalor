"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { aprovarOferta, devolverOferta } from "@/ofertas/aprovacao";

export type EstadoDaDecisao = { motivo?: string; erroNoMotivo?: string; falha?: string } | null;

const MUDOU = "Esta promoção mudou ou já foi decidida. Atualize a página.";

/** Quando dá certo, a promoção sai da fila; a tela só mostra o que deu errado. */
export async function decidir(_: EstadoDaDecisao, formulario: FormData): Promise<EstadoDaDecisao> {
  const contexto = await exigirPapel("admin");
  const ofertaId = campo(formulario, "ofertaId");
  const envio = Number(campo(formulario, "envio"));
  if (!Number.isSafeInteger(envio)) return { falha: MUDOU };

  if (campo(formulario, "acao") === "aprovar") {
    if (!(await aprovarOferta(contexto, ofertaId, envio))) return { falha: MUDOU };
  } else {
    const motivo = campo(formulario, "motivo");
    const resultado = await devolverOferta(contexto, ofertaId, envio, motivo);
    if (resultado === "sem_motivo") return { motivo, erroNoMotivo: "Escreva o que corrigir, com até 500 letras." };
    if (resultado === "indisponivel") return { falha: MUDOU };
  }
  revalidatePath("/admin/promocoes");
  return null;
}
