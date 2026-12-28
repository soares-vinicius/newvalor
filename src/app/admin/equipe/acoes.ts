"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { criarLinkDeAcesso } from "@/equipe/link";
import { darAcesso, retirarAcesso } from "@/equipe/equipe";

export type EstadoDoAcesso = { dados: { email: string }; erros: { email?: string }; aviso?: string; link?: string | null };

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
  const link = await criarLinkDeAcesso(contexto, email);
  return {
    link,
    dados: { email: "" },
    erros: {},
    aviso: link
      ? "Acesso dado."
      : resultado.conviteEnviado
      ? `Acesso dado. Convite enviado para ${email.trim()}.`
      : "Acesso dado, mas o convite não saiu. Avise a pessoa: ela já pode entrar com este e-mail.",
  };
}

/** Para quem esqueceu a senha ou perdeu o link, em qualquer perfil. */
export async function gerarLink(_: EstadoDoAcesso, formulario: FormData): Promise<EstadoDoAcesso> {
  const contexto = await exigirPapel("admin");
  const email = campo(formulario, "email");
  const link = await criarLinkDeAcesso(contexto, email);
  if (!link) return { dados: { email }, erros: { email: "Não há conta ativa com este e-mail." } };
  return { dados: { email: "" }, erros: {}, aviso: `Link criado para ${email.trim()}. O anterior não vale mais.`, link };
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
