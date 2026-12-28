"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { convidarFamiliar, FAMILIARES_POR_PESSOA, removerFamiliar, sairDoClube } from "@/familiares/familiares";

export type EstadoDoFamiliar = { dados: { apelido: string }; erros: { apelido?: string }; aviso?: string };

const ERROS = {
  apelido_invalido: "Escreva um nome com até 40 letras, sem números.",
  limite: `Você já tem ${FAMILIARES_POR_PESSOA} familiares ou convites. Remova um para convidar outra pessoa.`,
};

export async function convidar(_: EstadoDoFamiliar, formulario: FormData): Promise<EstadoDoFamiliar> {
  const contexto = await exigirPapel("colaborador");
  const apelido = campo(formulario, "apelido");
  const resultado = await convidarFamiliar(contexto, apelido);
  if (resultado !== "ok") return { dados: { apelido }, erros: { apelido: ERROS[resultado] } };
  revalidatePath("/clube/familiares");
  return { dados: { apelido: "" }, erros: {}, aviso: "Convite pronto. Envie o endereço abaixo para a pessoa." };
}

export async function remover(id: string, _: string, formulario: FormData): Promise<string> {
  const contexto = await exigirPapel("colaborador");
  if (campo(formulario, "certeza") !== "sim") return "Marque a confirmação para remover.";
  await removerFamiliar(contexto, String(id));
  revalidatePath("/clube/familiares");
  return "";
}

/** Só o familiar sai sozinho. O funcionário perde o acesso pelo RH. */
export async function sairComoFamiliar(formulario: FormData): Promise<void> {
  const contexto = await exigirPapel("colaborador");
  if (!contexto.familiar || campo(formulario, "certeza") !== "sim") redirect("/perfil");
  await sairDoClube(contexto);
  redirect("/entrar");
}
