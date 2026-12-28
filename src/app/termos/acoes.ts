"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { obterSessao } from "@/acesso/sessao";
import { aceitarTermos } from "@/termos/aceite";

export async function aceitar(formulario: FormData): Promise<void> {
  const contexto = await obterSessao(await headers());
  if (!contexto) redirect("/entrar");
  if (contexto.papel !== "colaborador") redirect("/clube");
  const aceitou = await aceitarTermos(contexto, String(formulario.get("versao") ?? ""));
  redirect(aceitou ? "/inicio" : "/termos?mudou=1");
}
