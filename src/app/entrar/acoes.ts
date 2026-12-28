"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { continuarAutorizacao } from "@/assistente/continuar";
import { campo } from "@/comum/formulario";
import { obterAutenticacao } from "@/entrada/autenticacao";
import { entrarNaDemonstracao } from "@/entrada/demonstracao";
import { entrarComCodigo, pedirCodigo, type Resultado } from "@/entrada/entrar";

export type Estado = { etapa: "email" | "codigo"; email: string; erro?: string; aviso?: string };

const ERROS: Record<Exclude<Resultado, "ok">, string> = {
  email_invalido: "Confira o e-mail. Exemplo: nome@empresa.com.br",
  codigo_invalido: "O código não confere ou já venceu. Confira os 6 números ou peça outro.",
  bloqueado: "Foram muitas tentativas. Espere 15 minutos e tente de novo.",
};

export async function avancar(anterior: Estado, dados: FormData): Promise<Estado> {
  const email = campo(dados, "email");
  const acao = campo(dados, "acao");
  if (acao === "trocar-email") return { etapa: "email", email };

  if (acao === "entrar") {
    const { resultado } = await entrarComCodigo(email, campo(dados, "codigo"), await headers());
    if (resultado === "ok") redirect(continuarAutorizacao(campo(dados, "autorizacao")) ?? "/inicio");
    return { etapa: "codigo", email, erro: ERROS[resultado] };
  }

  const resultado = await pedirCodigo(email, await headers());
  if (resultado !== "ok") return { etapa: anterior.etapa, email, erro: ERROS[resultado] };
  return { etapa: "codigo", email, aviso: acao === "reenviar" ? "Pedido feito. Use sempre o código mais recente." : undefined };
}

/** Só funciona na demonstração. Devolve true se a entrada falhou. */
export async function entrarComo(_: boolean, dados: FormData): Promise<boolean> {
  try {
    if (!(await entrarNaDemonstracao(campo(dados, "perfil"), await headers()))) return true;
  } catch (erro) {
    console.error("Falha ao entrar na demonstração:", erro);
    return true;
  }
  redirect(continuarAutorizacao(campo(dados, "autorizacao")) ?? "/inicio");
}

export async function sair(): Promise<void> {
  await obterAutenticacao().api.signOut({ headers: await headers() });
  redirect("/entrar");
}
