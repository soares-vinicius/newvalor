"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { exigirPapel } from "@/acesso/exigir";
import { avisarNovidades } from "@/avisos/avisos";
import { campo } from "@/comum/formulario";
import { aprovarOferta, devolverOferta } from "@/ofertas/aprovacao";

export type EstadoDaDecisao = { motivo?: string; erroNoMotivo?: string; falha?: string; feito?: string } | null;

const MUDOU = "Esta promoção mudou ou já foi decidida. Atualize a página.";

/** Quando dá certo, a promoção sai da fila; quem anuncia é a lista. */
export async function decidir(_: EstadoDaDecisao, formulario: FormData): Promise<EstadoDaDecisao> {
  const contexto = await exigirPapel("admin");
  const ofertaId = campo(formulario, "ofertaId");
  const envio = Number(campo(formulario, "envio"));
  if (!Number.isSafeInteger(envio)) return { falha: MUDOU };

  if (campo(formulario, "acao") === "aprovar") {
    if (!(await aprovarOferta(contexto, ofertaId, envio))) return { falha: MUDOU };
    after(() => avisarNovidades(contexto)); // depois da resposta: a equipe não espera os envios
    revalidatePath("/admin/promocoes");
    return { feito: "aprovada" };
  }
  const motivo = campo(formulario, "motivo");
  const resultado = await devolverOferta(contexto, ofertaId, envio, motivo);
  if (resultado === "sem_motivo") return { motivo, erroNoMotivo: "Escreva o que corrigir, com até 500 letras." };
  if (resultado === "indisponivel") return { falha: MUDOU };
  revalidatePath("/admin/promocoes");
  return { feito: "devolvida" };
}
