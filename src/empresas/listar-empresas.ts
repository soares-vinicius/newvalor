import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";

export type EmpresaNaLista = { id: string; nome: string; cnpj: string; ativa: boolean; emailDoRh: string | null };

export async function listarEmpresas(contexto: ContextoAdmin): Promise<EmpresaNaLista[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<EmpresaNaLista>(
      `SELECT e.id, e.nome, e.cnpj, e.situacao = 'ativa' AS ativa,
              (SELECT u.email FROM usuario u WHERE u.empresa_id = e.id AND u.papel = 'rh' ORDER BY u.criado_em, u.id LIMIT 1)
                AS "emailDoRh"
         FROM empresa e ORDER BY e.nome, e.id`,
    ),
  );
  return rows;
}
