"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { conferirOferta } from "@/ofertas/garantia";
import { mudancaConhecida, mudarOferta, type MudancaDaEquipe } from "@/ofertas/equipe";

export type EstadoDaMudanca = { texto: string; falhou: boolean } | null;

const TEXTOS: Record<MudancaDaEquipe, string> = {
  pausar: "Pausada. Cupons já gerados continuam valendo.",
  retomar: "A promoção voltou a aparecer.",
  encerrar: "Encerrada. Cupons já gerados continuam valendo.",
};

const NADA_MUDOU = { texto: "Nada mudou. Confira a situação da promoção.", falhou: true };

export async function mudar(_: EstadoDaMudanca, formulario: FormData): Promise<EstadoDaMudanca> {
  const contexto = await exigirPapel("admin");
  const acao = campo(formulario, "acao");
  if (acao === "conferir") {
    const conferiu = await conferirOferta(contexto, campo(formulario, "ofertaId"));
    revalidatePath("/admin/promocoes", "layout");
    return conferiu ? { texto: "Conferida hoje.", falhou: false } : NADA_MUDOU;
  }
  const mudou = mudancaConhecida(acao) && (await mudarOferta(contexto, campo(formulario, "ofertaId"), acao));
  revalidatePath("/admin/promocoes/todas");
  return mudou
    ? { texto: TEXTOS[acao], falhou: false }
    : NADA_MUDOU;
}
