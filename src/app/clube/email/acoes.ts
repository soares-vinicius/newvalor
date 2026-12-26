"use server";

import { redirect } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { responderTroca } from "@/colaboradores/troca-de-email";
import { campo } from "@/comum/formulario";

export async function responder(_: string | null, formulario: FormData): Promise<string | null> {
  const contexto = await exigirPapel("colaborador");
  const resposta = await responderTroca(contexto, campo(formulario, "novo"), campo(formulario, "resposta") === "confirmar");
  if (resposta === "mudou") return "O pedido mudou ou já foi respondido. Atualize a página.";
  if (resposta === "email_em_uso") return "Este e-mail não pode mais ser usado. Peça outro ao RH.";
  // Confirmar encerra as sessões: a pessoa entra de novo, já com o e-mail novo.
  redirect(resposta === "trocado" ? "/entrar" : "/clube");
}
