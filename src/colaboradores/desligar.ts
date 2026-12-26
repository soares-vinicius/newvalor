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
