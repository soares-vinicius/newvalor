"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { continuarAutorizacao } from "@/assistente/continuar";
import { normalizarEmail } from "@/comum/email";
import { campo } from "@/comum/formulario";
import { entradaPorSenha } from "@/config/entrada";
import { obterAutenticacao } from "@/entrada/autenticacao";
import { entrarNaDemonstracao } from "@/entrada/demonstracao";
import { entrarComCodigo, pedirCodigo, type Resultado } from "@/entrada/entrar";
import { entrarComSenha, type ResultadoDaSenha } from "@/entrada/senha";
import { COOKIE_DO_LOGIN, comecarLogin } from "@/login-da-empresa/entrar";

export type Estado = { etapa: "email" | "codigo" | "empresa"; email: string; erro?: string; aviso?: string };

const ERROS: Record<Exclude<Resultado, "ok">, string> = {
  email_invalido: "Confira o e-mail. Exemplo: nome@empresa.com.br",
  codigo_invalido: "O código não confere ou já venceu. Confira os 6 números ou peça outro.",
  bloqueado: "Foram muitas tentativas. Espere 15 minutos e tente de novo.",
};

const ERROS_DA_EMPRESA = {
  email_invalido: ERROS.email_invalido,
  sem_login: "Não há login da empresa para este e-mail. Volte e entre de outra forma.",
  fora_do_ar: "O login da empresa não respondeu. Tente de novo ou avise a TI.",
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

  if (acao === "ver-empresa") {
    return normalizarEmail(email) ? { etapa: "empresa", email } : { etapa: "email", email, erro: ERROS.email_invalido };
  }
  if (acao === "empresa") {
    const comeco = await comecarLogin(email, campo(dados, "autorizacao"));
    if (!comeco.ok) return { etapa: "email", email, erro: ERROS_DA_EMPRESA[comeco.motivo] };
    (await cookies()).set(COOKIE_DO_LOGIN, comeco.cookie, comeco.opcoes);
    redirect(comeco.destino);
  }

  // Sem envio de e-mail, o código nunca chegaria.
  if (entradaPorSenha()) return { etapa: "email", email };

  const resultado = await pedirCodigo(email, await headers());
  if (resultado === "use_o_login_da_empresa") return { etapa: "empresa", email };
  if (resultado !== "ok") return { etapa: anterior.etapa, email, erro: ERROS[resultado] };
  return { etapa: "codigo", email, aviso: acao === "reenviar" ? "Pedido feito. Use sempre o código mais recente." : undefined };
}

export type EstadoDaEntrada = { quem: string; erro?: string };

const ERROS_COM_SENHA: Record<Exclude<ResultadoDaSenha, "ok">, string> = {
  nao_confere: "Os dados não conferem. Confira o número e a senha.",
  bloqueado: ERROS.bloqueado,
  mais_de_uma: "Há mais de uma conta com esta matrícula. Entre com o CPF ou o e-mail.",
};

export async function entrarComASenha(_: EstadoDaEntrada, dados: FormData): Promise<EstadoDaEntrada> {
  const quem = campo(dados, "quem");
  const { resultado } = await entrarComSenha(quem, campo(dados, "senha"), await headers());
  if (resultado === "ok") redirect(continuarAutorizacao(campo(dados, "autorizacao")) ?? "/inicio");
  return { quem, erro: ERROS_COM_SENHA[resultado] };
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
