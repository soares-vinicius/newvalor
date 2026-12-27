import type { Contexto } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarNome } from "@/comum/nome";

/** Nome vazio: a pessoa não informou. A equipe interna não tem organização. */
export type Perfil = { nome: string; email: string; organizacao: string | null };

export type ErroNoNome = "longo" | "com_numero";

/** O perfil de quem está pedindo. Não há como pedir o de outra pessoa. */
export async function buscarPerfil(contexto: Contexto): Promise<Perfil | null> {
  const { rows } = await comContexto(contexto, (banco) => banco.query<Perfil>("SELECT * FROM meu_perfil()"));
  return rows[0] ?? null;
}

/** Deixar em branco apaga o nome. Número é recusado para ninguém guardar um CPF no perfil. */
export async function mudarNome(
  contexto: Contexto,
  digitado: string,
): Promise<{ ok: true; nome: string } | { ok: false; erro: ErroNoNome }> {
  const nome = digitado.trim() ? normalizarNome(digitado) : "";
  if (nome === null) return { ok: false, erro: "longo" };
  if (/\d/.test(nome)) return { ok: false, erro: "com_numero" };
  await comContexto(contexto, (banco) => banco.query("SELECT mudar_meu_nome($1)", [nome]));
  return { ok: true, nome };
}
