"use server";

import { redirect } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { gerarCupom, type Recusa } from "@/cupons/cupons";

const TEXTOS: Record<Recusa, string> = {
  oferta_indisponivel: "Esta promoção não está mais disponível.",
  limite_por_pessoa: "Você já usou esta promoção o máximo de vezes.",
  oferta_esgotada: "Os cupons desta promoção acabaram.",
  colaborador_sem_acesso: "Seu acesso ao clube não está ativo. Fale com o RH da sua empresa.",
};

export async function gerar(_: string | null, formulario: FormData): Promise<string | null> {
  const contexto = await exigirPapel("colaborador");
  const resultado = await gerarCupom(contexto, campo(formulario, "ofertaId"));
  if (!resultado.ok) return TEXTOS[resultado.motivo];
  redirect("/clube/cupons");
}
