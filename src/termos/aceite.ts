import type { ContextoColaborador } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { VERSAO_DOS_TERMOS } from "./texto";

export type Aceite = { em: Date; versao: string };

export async function buscarAceite(contexto: ContextoColaborador): Promise<Aceite | null> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<Aceite>(
      `SELECT termos_aceitos_em AS em, termos_versao AS versao FROM colaborador
        WHERE empresa_id = ctx_empresa() AND id = ctx_colaborador() AND termos_aceitos_em IS NOT NULL`,
    ),
  );
  return rows[0] ?? null;
}

/**
 * Ativa a conta e grava quando e qual texto a pessoa aceitou. Repetir não muda o primeiro aceite.
 * Devolve false se a versão lida não é a atual: a pessoa precisa ler o texto novo.
 */
export async function aceitarTermos(contexto: ContextoColaborador, versaoLida: string): Promise<boolean> {
  if (versaoLida !== VERSAO_DOS_TERMOS) return false;
  await comContexto(contexto, (banco) =>
    banco.query(
      `UPDATE colaborador SET situacao = 'ativo', termos_aceitos_em = now(), termos_versao = $1
        WHERE empresa_id = ctx_empresa() AND id = ctx_colaborador() AND situacao = 'convidado'`,
      [versaoLida],
    ),
  );
  return true;
}
