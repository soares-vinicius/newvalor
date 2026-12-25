"use server";

import { exigirPapel } from "@/acesso/exigir";
import { desligarColaborador } from "@/colaboradores/desligar";
import { listarColaboradores, type Lista } from "@/colaboradores/listar";

// A busca vai no corpo do pedido, não na URL: alguém pode digitar um CPF no campo.
export async function buscar(busca: string): Promise<Lista> {
  return listarColaboradores(await exigirPapel("rh"), String(busca));
}

export async function desligar(id: string, busca: string): Promise<{ desligou: boolean; lista: Lista }> {
  const contexto = await exigirPapel("rh");
  const desligou = await desligarColaborador(contexto, String(id));
  return { desligou, lista: await listarColaboradores(contexto, String(busca)) };
}
