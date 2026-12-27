import type { ContextoRh } from "@/acesso/contexto";
import { registrarImportacao } from "@/auditoria/registrar";
import { comContexto } from "@/banco/conexao";
import { semNulo } from "@/comum/texto";
import { normalizarCpf, protegerCpf } from "./cpf";

/** Como na lista, não diz se a pessoa já ativou a conta. */
export type Ficha = { id: string; email: string; desligada: boolean; emailNovo: string | null };

/** Null: a pessoa não existe nesta empresa. */
export async function buscarFicha(contexto: ContextoRh, id: string): Promise<Ficha | null> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<Ficha>(
      `SELECT c.id, c.email, c.situacao = 'desligado' AS desligada, t.email_novo AS "emailNovo"
         FROM colaborador c LEFT JOIN troca_de_email t ON t.colaborador_id = c.id AND t.empresa_id = c.empresa_id
        WHERE c.empresa_id = ctx_empresa() AND c.id::text = $1`,
      [semNulo(id)],
    ),
  );
  return rows[0] ?? null;
}

export type Conferencia = "invalido" | "confere" | "diferente" | "nao_encontrada";

/** O número não fica guardado, então o RH digita o do documento e o sistema diz se é o mesmo do cadastro. */
export async function conferirCpf(contexto: ContextoRh, id: string, digitado: string): Promise<Conferencia> {
  const cpf = normalizarCpf(digitado);
  if (!cpf) return "invalido";
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ confere: boolean }>(
      "SELECT cpf_hmac = $2 AS confere FROM colaborador WHERE empresa_id = ctx_empresa() AND id::text = $1",
      [semNulo(id), protegerCpf(cpf, contexto.empresaId)],
    ),
  );
  if (!rows[0]) return "nao_encontrada";
  return rows[0].confere ? "confere" : "diferente";
}

export type CorrecaoDoCpf = "invalido" | "corrigido" | "de_outra_pessoa" | "nao_encontrada";

/** Troca o CPF digitado errado no cadastro. O acesso, os cupons e o e-mail da pessoa não mudam. */
export async function corrigirCpf(contexto: ContextoRh, id: string, digitado: string): Promise<CorrecaoDoCpf> {
  const cpf = normalizarCpf(digitado);
  if (!cpf) return "invalido";
  try {
    return await comContexto(contexto, async (banco) => {
      const { rowCount } = await banco.query(
        `UPDATE colaborador SET cpf_hmac = $2
          WHERE empresa_id = ctx_empresa() AND id::text = $1 AND situacao <> 'desligado'`,
        [semNulo(id), protegerCpf(cpf, contexto.empresaId)],
      );
      if (rowCount !== 1) return "nao_encontrada";
      // Na auditoria, mudar o cadastro de uma pessoa conta como importação de uma pessoa, igual ao cadastro sem planilha.
      await registrarImportacao(banco, 1);
      return "corrigido";
    });
  } catch (erro) {
    if ((erro as { code?: string }).code === "23505") return "de_outra_pessoa";
    throw erro;
  }
}
