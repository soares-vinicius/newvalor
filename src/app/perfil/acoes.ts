"use server";

import { revalidatePath } from "next/cache";
import { exigirEntrada } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { mudarNome, type ErroNoNome } from "@/perfil/perfil";

export type EstadoDoPerfil = { dados: { nome: string }; erros: { nome?: string }; aviso?: string };

const ERROS: Record<ErroNoNome, string> = {
  longo: "Use até 120 letras.",
  com_numero: "Escreva só o nome, sem números.",
};

export async function salvar(_: EstadoDoPerfil, formulario: FormData): Promise<EstadoDoPerfil> {
  const contexto = await exigirEntrada();
  const digitado = campo(formulario, "nome");
  const resultado = await mudarNome(contexto, digitado);
  if (!resultado.ok) return { dados: { nome: digitado }, erros: { nome: ERROS[resultado.erro] } };
  // Sem isto, o botão Voltar mostraria a saudação com o nome antigo.
  revalidatePath("/clube");
  const { nome } = resultado;
  return { dados: { nome }, erros: {}, aviso: nome ? "Nome salvo." : "Pronto. Seu perfil está sem nome." };
}
