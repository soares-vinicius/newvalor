import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { variavel } from "@/config/ambiente";
import { NOME_PRODUTO } from "@/config/produto";
import { tentarEnviar } from "@/email/enviar";

/** O convite não dá acesso sozinho: a pessoa ainda entra com o código enviado a esse e-mail. */
export const enviarConvite = ({ empresa, email }: { empresa: string; email: string }): Promise<boolean> =>
  tentarEnviar({
    para: email,
    assunto: `Convite para o RH: ${NOME_PRODUTO}`,
    texto: `A empresa ${empresa} agora participa da ${NOME_PRODUTO}, e você foi indicado como RH. Para entrar, acesse ${new URL("/entrar", variavel("SITE_URL")).href} e use este e-mail.`,
  });

async function buscarConvidado(contexto: ContextoAdmin, empresaId: string): Promise<{ empresa: string; email: string } | undefined> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ empresa: string; email: string }>(
      `SELECT e.nome AS empresa, u.email FROM empresa e JOIN usuario u ON u.empresa_id = e.id AND u.papel = 'rh'
        WHERE e.id::text = $1 AND e.situacao = 'ativa' ORDER BY u.criado_em, u.id LIMIT 1`,
      [empresaId],
    ),
  );
  return rows[0];
}

/** Devolve false se a empresa não existe, está suspensa ou se o e-mail não saiu. */
export async function reenviarConvite(contexto: ContextoAdmin, empresaId: string): Promise<boolean> {
  const convidado = await buscarConvidado(contexto, empresaId);
  return convidado ? enviarConvite(convidado) : false;
}

export const emailDoConvite = async (contexto: ContextoAdmin, empresaId: string): Promise<string | undefined> =>
  (await buscarConvidado(contexto, empresaId))?.email;
