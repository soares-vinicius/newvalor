"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ERROS_DA_SENHA } from "@/app/senha";
import { campo } from "@/comum/formulario";
import { usarLink } from "@/entrada/senha";

export type EstadoDaSenha = { erros: { senha?: string; repetida?: string }; erro?: string };

export async function criarSenha(codigo: string, _: EstadoDaSenha, formulario: FormData): Promise<EstadoDaSenha> {
  const pedido = { senha: campo(formulario, "senha"), repetida: campo(formulario, "repetida") };
  const { resultado } = await usarLink(String(codigo), pedido, await headers());
  if (resultado === "ok") redirect("/inicio");
  if (resultado === "link_invalido") return { erros: {}, erro: "Este link não vale mais. Peça outro à equipe." };
  return { erros: ERROS_DA_SENHA[resultado] };
}
