"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { criarChave, desligarLigacao } from "@/folha/ligacao";

export type EstadoDaFolha = { chave?: string; aviso: string };

export async function agirNaFolha(_: EstadoDaFolha, formulario: FormData): Promise<EstadoDaFolha> {
  const contexto = await exigirPapel("rh");
  const acao = campo(formulario, "acao");
  if (acao === "criar") {
    const chave = await criarChave(contexto);
    revalidatePath("/rh/folha");
    return { chave, aviso: "Chave criada. Copie agora: ela não aparece de novo." };
  }
  if (acao !== "desligar") return { aviso: "" };
  await desligarLigacao(contexto);
  revalidatePath("/rh/folha");
  return { aviso: "Ligação desligada. Ninguém perdeu o acesso." };
}
