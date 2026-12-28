"use server";

import { redirect } from "next/navigation";
import { exigirColaboradorSemTermos } from "@/acesso/exigir";
import { responderTroca } from "@/colaboradores/troca-de-email";
import { campo } from "@/comum/formulario";

export type Falha = { texto: string } | null;

export async function responder(_: Falha, formulario: FormData): Promise<Falha> {
  const contexto = await exigirColaboradorSemTermos();
  const resposta = await responderTroca(contexto, campo(formulario, "novo"), campo(formulario, "resposta") === "confirmar");
  if (resposta === "mudou") return { texto: "O pedido mudou ou já foi respondido. Atualize a página." };
  if (resposta === "email_em_uso") return { texto: "Este e-mail não pode mais ser usado. Peça outro ao RH." };
  // Confirmar encerra as sessões: a pessoa entra de novo, já com o e-mail novo.
  redirect(resposta === "trocado" ? "/entrar" : "/inicio");
}
