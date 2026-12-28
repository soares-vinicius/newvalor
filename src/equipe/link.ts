import { randomBytes } from "node:crypto";
import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarEmail } from "@/comum/email";
import { variavel } from "@/config/ambiente";
import { emDemonstracao } from "@/config/demonstracao";
import { entradaPorSenha } from "@/config/entrada";
import { resumirLink } from "@/entrada/senha";

/**
 * Endereço para a pessoa criar a senha, no primeiro acesso ou se ela esqueceu. Vale 7 dias e uma vez só, e um novo
 * anula o anterior. Null se o e-mail não tem conta ativa ou se o site usa código por e-mail.
 */
export async function criarLinkDeAcesso(contexto: ContextoAdmin, digitado: string): Promise<string | null> {
  const email = normalizarEmail(digitado);
  if (!entradaPorSenha() || emDemonstracao() || !email) return null;
  const codigo = randomBytes(32).toString("base64url");
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ criou: boolean }>("SELECT criar_link_de_acesso($1, $2) AS criou", [email, resumirLink(codigo)]),
  );
  return rows[0]!.criou ? new URL(`/acesso/${codigo}`, variavel("SITE_URL")).href : null;
}
