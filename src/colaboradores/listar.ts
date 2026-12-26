import type { ContextoRh } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { semNulo } from "@/comum/texto";

export const PESSOAS_POR_LISTA = 50;

/** Não diz se a pessoa já ativou a conta: o RH vê a adesão só em número agregado. */
export type Pessoa = { id: string; email: string; desligada: boolean };
export type Lista = { busca: string; pessoas: Pessoa[]; total: number };

export async function listarColaboradores(contexto: ContextoRh, digitado = ""): Promise<Lista> {
  const busca = semNulo(digitado).trim().toLowerCase();
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<Pessoa & { total: number }>(
      `SELECT id, email, situacao = 'desligado' AS desligada, count(*) OVER ()::int AS total
         FROM colaborador
        WHERE empresa_id = ctx_empresa() AND strpos(email, $1) > 0
        ORDER BY desligada, email LIMIT $2`,
      [busca, PESSOAS_POR_LISTA],
    ),
  );
  return {
    busca,
    pessoas: rows.map(({ id, email, desligada }) => ({ id, email, desligada })),
    total: rows[0]?.total ?? 0,
  };
}
