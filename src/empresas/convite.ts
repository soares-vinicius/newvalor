import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { variavel } from "@/config/ambiente";
import { NOME_PRODUTO } from "@/config/produto";
import { enviarEmail } from "@/email/enviar";

/** O convite não dá acesso sozinho: a pessoa ainda entra com o código enviado a esse e-mail. */
export async function enviarConvite({ empresa, email }: { empresa: string; email: string }): Promise<boolean> {
  try {
    await enviarEmail({
      para: email,
      assunto: `Convite para o RH: ${NOME_PRODUTO}`,
      texto: `A empresa ${empresa} agora participa do ${NOME_PRODUTO}, e você foi indicado como RH. Para entrar, acesse ${new URL("/entrar", variavel("SITE_URL")).href} e use este e-mail.`,
    });
    return true;
  } catch (erro) {
    console.error("Falha ao enviar o convite do RH:", erro instanceof Error ? erro.name : "erro");
    return false;
  }
}

/** Devolve false se a empresa não existe ou se o e-mail não saiu. */
export async function reenviarConvite(contexto: ContextoAdmin, empresaId: string): Promise<boolean> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ empresa: string; email: string }>(
      `SELECT e.nome AS empresa, u.email FROM empresa e JOIN usuario u ON u.empresa_id = e.id AND u.papel = 'rh'
        WHERE e.id::text = $1 ORDER BY u.criado_em LIMIT 1`,
      [empresaId],
    ),
  );
  return rows[0] ? enviarConvite(rows[0]) : false;
}
