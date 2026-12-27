"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { descartarEdicao, editarOferta, enviarOferta, pausarOferta, retomarOferta } from "@/ofertas/ofertas";
import { comErros, lerPromocao, type EstadoDaPromocao } from "./envio";

export async function enviar(anterior: EstadoDaPromocao, formulario: FormData): Promise<EstadoDaPromocao> {
  const contexto = await exigirPapel("parceiro");
  const enviada = await lerPromocao(formulario);
  const { ofertaId, campos, lojas, imagem } = enviada;
  const resultado = ofertaId
    ? await editarOferta(contexto, ofertaId, campos, lojas, imagem)
    : await enviarOferta(contexto, campos, lojas, imagem);
  if (!resultado.ok) {
    return comErros(anterior, enviada, resultado, "Esta promoção não pode mais ser editada. Volte para a lista e confira.");
  }
  revalidatePath("/parceiro/promocoes");
  redirect("/parceiro/promocoes");
}

export type EstadoDoBotao = { texto: string; falhou: boolean } | null;
export type AcaoNaPromocao = "pausar" | "retomar" | "descartar";

const FEITO: Record<AcaoNaPromocao, string> = {
  pausar: "Pausada. Cupons já gerados continuam valendo.",
  retomar: "A promoção voltou a aparecer.",
  descartar: "Mudança descartada.",
};

export async function mudarSituacao(_: EstadoDoBotao, formulario: FormData): Promise<EstadoDoBotao> {
  const contexto = await exigirPapel("parceiro");
  const ofertaId = campo(formulario, "ofertaId");
  const pedida = campo(formulario, "acao");
  const acao: AcaoNaPromocao = pedida === "pausar" || pedida === "descartar" ? pedida : "retomar";
  const executar = { pausar: pausarOferta, retomar: retomarOferta, descartar: descartarEdicao }[acao];
  const mudou = await executar(contexto, ofertaId);
  revalidatePath("/parceiro/promocoes");
  if (!mudou) return { texto: "Nada mudou. Confira a situação da promoção.", falhou: true };
  return { texto: FEITO[acao], falhou: false };
}
