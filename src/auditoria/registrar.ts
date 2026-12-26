import type { PoolClient } from "pg";

/** Registra que um assistente de IA consultou dados em nome da pessoa. */
export async function registrarConsulta(banco: PoolClient, consulta: "promocoes" | "relatorio"): Promise<void> {
  await banco.query(
    "INSERT INTO registro_auditoria (empresa_id, ator, acao) VALUES (ctx_empresa(), ctx_ator(), $1)",
    [`assistente.${consulta}`],
  );
}

/**
 * Registra a importação da lista, com o total de pessoas e sem dados de ninguém.
 * Desligamento, oferta e cupom não passam por aqui: o próprio banco registra.
 */
export async function registrarImportacao(banco: PoolClient, quantidade: number): Promise<void> {
  await banco.query(
    `INSERT INTO registro_auditoria (empresa_id, ator, acao, quantidade)
     VALUES (ctx_empresa(), ctx_ator(), 'colaborador.importacao', $1)`,
    [quantidade],
  );
}
