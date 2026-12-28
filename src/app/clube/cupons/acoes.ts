"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { formatarCentavos } from "@/comum/formatar";
import { responderCupom } from "@/cupons/avaliar";
import { resgatarCashback } from "@/cupons/cupons";

/** Devolve o texto da falha, ou null se a resposta foi guardada. */
export async function responder(_: string | null, formulario: FormData): Promise<string | null> {
  const contexto = await exigirPapel("colaborador");
  const funcionou = campo(formulario, "funcionou");
  if (funcionou !== "sim" && funcionou !== "nao") return "Escolha se o cupom funcionou.";
  const guardou = await responderCupom(contexto, campo(formulario, "cupomId"), funcionou === "sim", campo(formulario, "loja"));
  revalidatePath("/clube", "layout");
  return guardou ? null : "Não dá mais para responder sobre este cupom.";
}

/** Devolve o que dizer à pessoa. Nenhum dinheiro é pago: o resgate só zera o saldo fictício. */
export async function resgatar(): Promise<string> {
  const total = await resgatarCashback(await exigirPapel("colaborador"));
  revalidatePath("/clube", "layout");
  return total > 0 ? `Resgate simulado de ${formatarCentavos(total)}. Nenhum dinheiro foi pago.` : "Você não tem saldo para resgatar.";
}
