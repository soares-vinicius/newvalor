"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { semNulo } from "@/comum/texto";
import { avisarDaLoja, favoritarLoja, favoritarOferta, marcarVistas } from "@/favoritos/favoritos";

// Os valores vêm do navegador, por isso passam por String e pela comparação com true antes do banco.

export async function favoritar(tipo: "oferta" | "loja", id: string, marcar: boolean): Promise<void> {
  const contexto = await exigirPapel("colaborador");
  await (tipo === "loja" ? favoritarLoja : favoritarOferta)(contexto, semNulo(String(id)), marcar === true);
  revalidatePath("/clube", "layout");
  revalidatePath("/inicio");
}

export async function avisar(marcaId: string, ligar: boolean): Promise<void> {
  const contexto = await exigirPapel("colaborador");
  await avisarDaLoja(contexto, semNulo(String(marcaId)), ligar === true);
  revalidatePath("/clube", "layout");
  revalidatePath("/inicio");
}

export async function marcarComoVistas(formulario: FormData): Promise<void> {
  const contexto = await exigirPapel("colaborador");
  await marcarVistas(contexto, new Date(campo(formulario, "lidoEm")));
  revalidatePath("/clube", "layout");
  revalidatePath("/inicio");
}
