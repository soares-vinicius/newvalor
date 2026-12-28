import type { ContextoRh } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { semNulo } from "@/comum/texto";

/**
 * Bloqueia a pessoa. O banco, na mesma transação, cancela os cupons em aberto, apaga as sessões
 * e registra quem desligou. Devolve false se ela não existe nesta empresa ou já estava desligada.
 */
export async function desligarColaborador(contexto: ContextoRh, id: string): Promise<boolean> {
  const { rowCount } = await comContexto(contexto, (banco) =>
    banco.query(
      `UPDATE colaborador SET situacao = 'desligado'
        WHERE empresa_id = ctx_empresa() AND id::text = $1 AND situacao <> 'desligado'`,
      [semNulo(id)],
    ),
  );
  return rowCount === 1;
}

/**
 * Devolve o acesso a quem voltou à empresa. O histórico continua, os cupons cancelados não voltam, e a pessoa aceita os
 * termos de novo ao entrar. Devolve false se ela não existe nesta empresa ou não estava desligada.
 */
export async function reativarColaborador(contexto: ContextoRh, id: string): Promise<boolean> {
  const { rowCount } = await comContexto(contexto, (banco) =>
    banco.query(
      `UPDATE colaborador SET situacao = 'convidado', termos_aceitos_em = NULL, termos_versao = NULL
        WHERE empresa_id = ctx_empresa() AND id::text = $1 AND situacao = 'desligado'`,
      [semNulo(id)],
    ),
  );
  return rowCount === 1;
}

/**
 * Apaga a conta de quem entrou pelo convite, para a pessoa certa entrar de novo. Quem entrar depois não vê o que a conta
 * anterior usou. Devolve false se ela não existe nesta empresa, foi desligada ou não entrou pelo convite.
 */
export async function refazerEntradaPorConvite(contexto: ContextoRh, id: string): Promise<boolean> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ refez: boolean }>("SELECT refazer_entrada_por_convite($1) AS refez", [semNulo(id)]),
  );
  return rows[0]!.refez;
}
