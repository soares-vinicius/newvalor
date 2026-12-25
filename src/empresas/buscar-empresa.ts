import type { PoolClient } from "pg";

export type Empresa = { id: string; nome: string };

/** Compara como texto para que um id malformado seja só "não encontrado". */
export async function buscarEmpresa(banco: PoolClient, id: string): Promise<Empresa | null> {
  const { rows } = await banco.query<Empresa>("SELECT id, nome FROM empresa WHERE id::text = $1", [id]);
  return rows[0] ?? null;
}
