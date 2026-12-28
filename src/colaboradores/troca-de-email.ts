import type { ContextoColaborador, QuemCuidaDaLista } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { variavel } from "@/config/ambiente";
import { NOME_PRODUTO } from "@/config/produto";
import { tentarEnviar } from "@/email/enviar";

export type Troca = { atual: string; novo: string };
export type RespostaDaTroca = "trocado" | "recusado" | "mudou" | "email_em_uso";

/**
 * Avisa no e-mail atual quem ainda não foi avisado de um pedido do RH.
 * No máximo uma mensagem por pessoa em 24 horas; ela continua valendo se o RH mudar o pedido, porque
 * não cita o e-mail novo, que é texto digitado por outra pessoa. Também não traz segredo: para confirmar, a pessoa entra com o e-mail atual.
 */
export async function avisarTrocas(contexto: QuemCuidaDaLista): Promise<void> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ id: string; email: string; novo: string }>(
      `SELECT t.colaborador_id AS id, c.email, t.email_novo AS novo
         FROM troca_de_email t JOIN colaborador c ON c.id = t.colaborador_id
        WHERE t.empresa_id = ctx_empresa() AND t.avisada_em IS NULL
          AND (c.troca_avisada_em IS NULL OR c.troca_avisada_em < now() - interval '24 hours')`,
    ),
  );
  for (const { id, email, novo } of rows) {
    const saiu = await tentarEnviar({
      para: email,
      assunto: `Confirme a troca do seu e-mail: ${NOME_PRODUTO}`,
      texto: `O RH da sua empresa pediu para trocar seu e-mail na ${NOME_PRODUTO}. Nada muda sem a sua confirmação. Para ver o e-mail novo e confirmar ou recusar, entre com o e-mail atual em ${new URL("/clube/email", variavel("SITE_URL")).href}. Se você não conhece o e-mail novo, recuse.`,
    });
    // Anota uma por uma: se a lista for longa e o tempo acabar no meio, ninguém recebe o aviso de novo.
    if (saiu) await anotarAviso(contexto, id, novo);
  }
}

async function anotarAviso(contexto: QuemCuidaDaLista, id: string, novo: string): Promise<void> {
  await comContexto(contexto, async (banco) => {
    await banco.query("UPDATE colaborador SET troca_avisada_em = now() WHERE empresa_id = ctx_empresa() AND id = $1", [id]);
    await banco.query(
      "UPDATE troca_de_email SET avisada_em = now() WHERE empresa_id = ctx_empresa() AND colaborador_id = $1 AND email_novo = $2",
      [id, novo],
    );
  });
}

/** O pedido que espera a resposta da pessoa, se houver. */
export async function buscarTroca(contexto: ContextoColaborador): Promise<Troca | null> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<Troca>(
      `SELECT c.email AS atual, t.email_novo AS novo FROM troca_de_email t JOIN colaborador c ON c.id = t.colaborador_id
        WHERE t.empresa_id = ctx_empresa() AND t.colaborador_id = ctx_colaborador()`,
    ),
  );
  return rows[0] ?? null;
}

/** `novo` é o e-mail que a pessoa leu na tela: se o RH mudou o pedido nesse meio-tempo, nada acontece. */
export async function responderTroca(
  contexto: ContextoColaborador,
  novo: string,
  aceita: boolean,
): Promise<RespostaDaTroca> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ resposta: RespostaDaTroca }>("SELECT responder_troca_de_email($1, $2) AS resposta", [novo, aceita]),
  );
  return rows[0]!.resposta;
}
