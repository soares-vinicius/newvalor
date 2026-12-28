import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarEmail } from "@/comum/email";
import { variavel } from "@/config/ambiente";
import { emDemonstracao } from "@/config/demonstracao";
import { NOME_PRODUTO } from "@/config/produto";
import { tentarEnviar } from "@/email/enviar";
import { registrarAcesso } from "@/entrada/responsavel";

export type PessoaDaEquipe = { id: string; email: string; voce: boolean };
export type ResultadoDoAcesso =
  | { ok: true; conviteEnviado: boolean }
  | { ok: false; motivo: "invalido" | "repetido" | "demonstracao" };

export async function listarEquipe(contexto: ContextoAdmin): Promise<PessoaDaEquipe[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<PessoaDaEquipe>(
      "SELECT id, email, id = $1 AS voce FROM usuario WHERE papel = 'admin' ORDER BY criado_em, email",
      [contexto.usuarioId],
    ),
  );
  return rows;
}

/** Quem entra na equipe pode tudo o que a equipe pode, inclusive chamar outras pessoas. */
export async function darAcesso(contexto: ContextoAdmin, emailDigitado: string): Promise<ResultadoDoAcesso> {
  // No site público, qualquer visita entra como equipe.
  if (emDemonstracao()) return { ok: false, motivo: "demonstracao" };
  const email = normalizarEmail(emailDigitado);
  if (!email) return { ok: false, motivo: "invalido" };
  try {
    await comContexto(contexto, async (banco) => {
      const { rows } = await banco.query<{ id: string }>(
        "INSERT INTO usuario (email, papel) VALUES ($1, 'admin') RETURNING id",
        [email],
      );
      await registrarAcesso(banco, "dado", rows[0]!.id);
    });
  } catch (erro) {
    const { code, constraint } = erro as { code?: string; constraint?: string };
    if (code === "23505" && constraint === "usuario_email") return { ok: false, motivo: "repetido" };
    throw erro;
  }
  const conviteEnviado = await tentarEnviar({
    para: email,
    assunto: `Convite para a equipe: ${NOME_PRODUTO}`,
    texto: `Você agora faz parte da equipe da ${NOME_PRODUTO}, com acesso de administração. Para entrar, acesse ${new URL("/entrar", variavel("SITE_URL")).href} e use este e-mail.`,
  });
  return { ok: true, conviteEnviado };
}

/** Vale na hora. False se a pessoa não é da equipe, se é quem está pedindo ou se nada mudou. */
export async function retirarAcesso(contexto: ContextoAdmin, usuarioId: string): Promise<boolean> {
  if (emDemonstracao()) return false;
  return comContexto(contexto, async (banco) => {
    // Trava a equipe toda: se duas pessoas se retirarem ao mesmo tempo, a segunda já não está na lista.
    const { rows } = await banco.query<{ id: string }>("SELECT id FROM usuario WHERE papel = 'admin' ORDER BY id FOR UPDATE");
    if (!rows.some(({ id }) => id === contexto.usuarioId)) return false;
    const { rowCount } = await banco.query("DELETE FROM usuario WHERE id::text = $1 AND papel = 'admin'", [usuarioId]);
    if (!rowCount) return false;
    await registrarAcesso(banco, "retirado", usuarioId);
    return true;
  });
}
