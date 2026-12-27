"use server";

import { exigirPapel } from "@/acesso/exigir";
import { desligarColaborador } from "@/colaboradores/desligar";
import { listarColaboradores, type Filtro, type Lista } from "@/colaboradores/listar";

// A busca vai no corpo do pedido, não na URL: alguém pode digitar um CPF no campo.
export async function buscar(filtro: Filtro): Promise<Lista> {
  return listarColaboradores(await exigirPapel("rh"), filtro);
}

export async function desligar(id: string, filtro: Filtro): Promise<{ desligou: boolean; lista: Lista }> {
  const contexto = await exigirPapel("rh");
  const desligou = await desligarColaborador(contexto, String(id));
  return { desligou, lista: await listarColaboradores(contexto, filtro) };
}
