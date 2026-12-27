"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { darAcesso, retirarAcesso } from "@/equipe/equipe";

export type EstadoDoAcesso = { dados: { email: string }; erros: { email?: string }; aviso?: string };

const ERROS = {
  invalido: "Confira o e-mail. Exemplo: nome@empresa.com.br",
  repetido: "Este e-mail já tem acesso, na equipe ou em outro perfil. Use outro.",
  demonstracao: "Na demonstração, a equipe não muda.",
};

export async function dar(_: EstadoDoAcesso, formulario: FormData): Promise<EstadoDoAcesso> {
  const contexto = await exigirPapel("admin");
  const email = campo(formulario, "email");
  const resultado = await darAcesso(contexto, email);
  if (!resultado.ok) return { dados: { email }, erros: { email: ERROS[resultado.motivo] } };
  revalidatePath("/admin/equipe");
  return {
    dados: { email: "" },
    erros: {},
    aviso: resultado.conviteEnviado
      ? `Acesso dado. Convite enviado para ${email.trim()}.`
      : "Acesso dado, mas o convite não saiu. Avise a pessoa: ela já pode entrar com este e-mail.",
  };
}

export type EstadoDaRetirada = { texto: string; falhou: boolean } | null;

export async function retirar(_: EstadoDaRetirada, formulario: FormData): Promise<EstadoDaRetirada> {
  const contexto = await exigirPapel("admin");
  const retirou = await retirarAcesso(contexto, campo(formulario, "usuarioId"));
  revalidatePath("/admin/equipe");
  return retirou
    ? { texto: "Acesso retirado. A pessoa já saiu do sistema.", falhou: false }
    : { texto: "Nada mudou. Confira a lista.", falhou: true };
}
