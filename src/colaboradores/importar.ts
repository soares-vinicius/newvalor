import type { PoolClient } from "pg";
import type { ContextoRh } from "@/acesso/contexto";
import { registrarImportacao } from "@/auditoria/registrar";
import { comContexto } from "@/banco/conexao";
import { protegerCpf } from "./cpf";
import { lerPlanilha, type LinhaComErro } from "./ler-planilha";

export type Resumo = {
  novas: number;
  atualizadas: number;
  semMudanca: number;
  comErro: LinhaComErro[];
  colunasIgnoradas: number;
};
export type ResultadoDaImportacao = { ok: true; resumo: Resumo } | { ok: false; motivo: string };

type Situacao = "nova" | "atualizada" | "igual" | "desligada" | "email_em_uso";

const RECUSAS: Partial<Record<Situacao, string>> = {
  desligada: "Esta pessoa foi desligada e continua sem acesso.",
  // Não diz onde o e-mail está em uso: pode ser em outra empresa.
  email_em_uso: "Este e-mail não pode ser usado. Peça outro à pessoa.",
};

/** Só calcula o que aconteceria. Nada é gravado, nem o arquivo. */
export const conferirPlanilha = (contexto: ContextoRh, bytes: Uint8Array) =>
  processar(contexto, bytes, "conferir_colaboradores");

/** Confere tudo de novo e grava as linhas válidas. As linhas com erro ficam de fora. */
export const importarPlanilha = (contexto: ContextoRh, bytes: Uint8Array) =>
  processar(contexto, bytes, "importar_colaboradores");

async function processar(
  contexto: ContextoRh,
  bytes: Uint8Array,
  funcao: "conferir_colaboradores" | "importar_colaboradores",
): Promise<ResultadoDaImportacao> {
  const planilha = lerPlanilha(bytes);
  if (!planilha.ok) return planilha;
  const { validas } = planilha;

  const executar = async (banco: PoolClient) => {
    const { rows } = await banco.query<{ posicao: number; situacao: Situacao }>(`SELECT * FROM ${funcao}($1, $2)`, [
      validas.map(({ email }) => email),
      validas.map(({ cpf }) => protegerCpf(cpf, contexto.empresaId)),
    ]);
    const contar = (situacao: Situacao) => rows.filter((linha) => linha.situacao === situacao).length;
    const recusadas = rows.flatMap(({ posicao, situacao }) => {
      const motivo = RECUSAS[situacao];
      return motivo ? [{ linha: validas[posicao - 1]!.linha, motivo }] : [];
    });
    const resumo: Resumo = {
      novas: contar("nova"),
      atualizadas: contar("atualizada"),
      semMudanca: contar("igual"),
      comErro: [...planilha.comErro, ...recusadas].sort((a, b) => a.linha - b.linha),
      colunasIgnoradas: planilha.colunasIgnoradas,
    };
    if (funcao === "importar_colaboradores") await registrarImportacao(banco, resumo.novas + resumo.atualizadas);
    return { ok: true, resumo } as const;
  };

  try {
    return await comContexto(contexto, executar);
  } catch (erro) {
    // O erro original do banco traz o e-mail no detalhe; por isso não segue adiante.
    if ((erro as { code?: string }).code === "23505") {
      return { ok: false, motivo: "A lista mudou durante a gravação, e nada foi salvo. Confira o arquivo de novo." };
    }
    throw erro;
  }
}
