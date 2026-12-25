import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { ContextoAdmin } from "./contexto";
import { obterSessao } from "./sessao";

/** Primeira linha de toda página e ação da administração. Outros papéis veem "não encontrado". */
export async function exigirAdmin(): Promise<ContextoAdmin> {
  const contexto = await obterSessao(await headers());
  if (!contexto) redirect("/entrar");
  if (contexto.papel !== "admin") notFound();
  return contexto;
}
