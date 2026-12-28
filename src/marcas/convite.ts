import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { variavel } from "@/config/ambiente";
import { NOME_PRODUTO } from "@/config/produto";
import { tentarEnviar } from "@/email/enviar";

export const enviarConvite = ({ marca, email }: { marca: string; email: string }): Promise<boolean> =>
  tentarEnviar({
    para: email,
    assunto: `Convite para Parceiro: ${NOME_PRODUTO}`,
    texto: `A marca ${marca} agora é parceira da ${NOME_PRODUTO}, e você foi indicado para cuidar dela. Para entrar, acesse ${new URL("/entrar", variavel("SITE_URL")).href} e use este e-mail.`,
  });

async function buscarConvidado(contexto: ContextoAdmin, marcaId: string): Promise<{ marca: string; email: string } | undefined> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ marca: string; email: string }>(
      `SELECT m.nome AS marca, u.email FROM marca m JOIN usuario u ON u.marca_id = m.id
        WHERE m.id::text = $1 AND m.situacao = 'ativa' ORDER BY u.criado_em, u.id LIMIT 1`,
      [marcaId],
    ),
  );
  return rows[0];
}

/** Devolve false se a marca não existe, está inativa ou se o e-mail não saiu. */
export async function reenviarConvite(contexto: ContextoAdmin, marcaId: string): Promise<boolean> {
  const convidado = await buscarConvidado(contexto, marcaId);
  return convidado ? enviarConvite(convidado) : false;
}

export const emailDoConvite = async (contexto: ContextoAdmin, marcaId: string): Promise<string | undefined> =>
  (await buscarConvidado(contexto, marcaId))?.email;
