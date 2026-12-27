import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Contexto, ContextoColaborador, ContextoDeEmpresa, Papel } from "./contexto";
import { obterSessao } from "./sessao";

/** Primeira linha de toda página e ação restrita. Outros papéis veem "não encontrado". */
export async function exigirPapel<P extends Papel>(papel: P): Promise<Extract<Contexto, { papel: P }>> {
  const contexto = await obterSessao(await headers());
  if (!contexto) redirect("/entrar");
  if (contexto.papel !== papel) notFound();
  exigirTermos(contexto);
  return contexto as Extract<Contexto, { papel: P }>;
}

/**
 * Só para responder à troca de e-mail, que vale antes do aceite: assim a resposta não conta ao RH
 * quem já ativou a conta. Tudo o mais usa exigirPapel.
 */
export async function exigirColaboradorSemTermos(): Promise<ContextoColaborador> {
  const contexto = await obterSessao(await headers());
  if (!contexto) redirect("/entrar");
  if (contexto.papel !== "colaborador") notFound();
  return contexto;
}

/** Para as páginas que o RH e o funcionário veem. Equipe e Parceiro veem "não encontrado". */
export async function exigirPessoaDeEmpresa(): Promise<ContextoDeEmpresa> {
  const contexto = await obterSessao(await headers());
  if (!contexto) redirect("/entrar");
  if (contexto.papel !== "rh" && contexto.papel !== "colaborador") notFound();
  exigirTermos(contexto);
  return contexto;
}

/** Para o que todo perfil tem, como a página da própria conta. */
export async function exigirEntrada(): Promise<Contexto> {
  const contexto = await obterSessao(await headers());
  if (!contexto) redirect("/entrar");
  exigirTermos(contexto);
  return contexto;
}

/** Quem ainda não aceitou os termos só vê a página deles. */
export function exigirTermos(contexto: Contexto): void {
  if (contexto.papel === "colaborador" && !contexto.termosAceitos) redirect("/termos");
}
