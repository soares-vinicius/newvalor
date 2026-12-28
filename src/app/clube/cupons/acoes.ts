"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { responderCupom } from "@/cupons/avaliar";

/** Devolve o texto da falha, ou null se a resposta foi guardada. */
export async function responder(_: string | null, formulario: FormData): Promise<string | null> {
  const contexto = await exigirPapel("colaborador");
  const funcionou = campo(formulario, "funcionou");
  if (funcionou !== "sim" && funcionou !== "nao") return "Escolha se o cupom funcionou.";
  const guardou = await responderCupom(contexto, campo(formulario, "cupomId"), funcionou === "sim", campo(formulario, "loja"));
  revalidatePath("/clube", "layout");
  return guardou ? null : "Não dá mais para responder sobre este cupom.";
}
