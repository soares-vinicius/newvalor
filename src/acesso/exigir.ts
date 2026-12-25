import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Contexto, Papel } from "./contexto";
import { obterSessao } from "./sessao";

/** Primeira linha de toda página e ação restrita. Outros papéis veem "não encontrado". */
export async function exigirPapel<P extends Papel>(papel: P): Promise<Extract<Contexto, { papel: P }>> {
  const contexto = await obterSessao(await headers());
  if (!contexto) redirect("/entrar");
  if (contexto.papel !== papel) notFound();
  return contexto as Extract<Contexto, { papel: P }>;
}
