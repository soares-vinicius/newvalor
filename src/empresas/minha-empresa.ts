import type { ContextoRh } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";

export type MinhaEmpresa = {
  nome: string;
  cnpj: string;
  emailsDoRh: string[];
  comAcesso: number;
  desligadas: number;
  emailsAConfirmar: number;
};

/** O que o RH precisa saber da própria empresa. "Com acesso" conta quem está liberado, não quem ativou a conta. */
export async function buscarMinhaEmpresa(contexto: ContextoRh): Promise<MinhaEmpresa> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<MinhaEmpresa>(
      `SELECT e.nome, e.cnpj,
              ARRAY(SELECT u.email FROM usuario u WHERE u.empresa_id = e.id AND u.papel = 'rh' ORDER BY u.email) AS "emailsDoRh",
              (SELECT count(*)::int FROM colaborador c WHERE c.empresa_id = e.id AND c.situacao <> 'desligado') AS "comAcesso",
              (SELECT count(*)::int FROM colaborador c WHERE c.empresa_id = e.id AND c.situacao = 'desligado') AS desligadas,
              (SELECT count(*)::int FROM troca_de_email t WHERE t.empresa_id = e.id) AS "emailsAConfirmar"
         FROM empresa e WHERE e.id = ctx_empresa()`,
    ),
  );
  return rows[0]!;
}
