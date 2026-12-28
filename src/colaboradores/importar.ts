import type { ContextoRh } from "@/acesso/contexto";
import { registrarImportacao } from "@/auditoria/registrar";
import { comContexto } from "@/banco/conexao";
import { normalizarEmail } from "@/comum/email";
import { semNulo } from "@/comum/texto";
import { ERRO_DO_CPF, normalizarCpf, protegerCpf } from "./cpf";
import { lerPlanilha, type LinhaComErro } from "./ler-planilha";
import { avisarTrocas } from "./troca-de-email";

export type Resumo = {
  novas: number;
  atualizadas: number;
  aConfirmar: number;
  /** Entre as novas, quem vai entrar pelo convite da empresa. */
  semEmail: number;
  semMudanca: number;
  comErro: LinhaComErro[];
  colunasIgnoradas: number;
};
export type ResultadoDaImportacao = { ok: true; resumo: Resumo } | { ok: false; motivo: string };

type Situacao = "nova" | "atualizada" | "igual" | "desligada" | "email_em_uso" | "a_confirmar";
type Funcao = "conferir_colaboradores" | "importar_colaboradores";

const ERRO_DO_EMAIL = "Confira o e-mail. Exemplo: nome@empresa.com.br";

const RECUSAS: Partial<Record<Situacao, string>> = {
  desligada: "Esta pessoa foi desligada. Se ela voltou, reative o acesso na ficha dela.",
  // Não diz onde o e-mail está em uso: pode ser em outra empresa.
  email_em_uso: "Este e-mail não pode ser usado. Peça outro à pessoa.",
};

/** Só calcula o que aconteceria. Nada é gravado, nem o arquivo. */
export const conferirPlanilha = (contexto: ContextoRh, bytes: Uint8Array) =>
  processar(contexto, bytes, "conferir_colaboradores");

/** Confere tudo de novo e grava as linhas válidas. As linhas com erro ficam de fora. */
export const importarPlanilha = (contexto: ContextoRh, bytes: Uint8Array) =>
  processar(contexto, bytes, "importar_colaboradores");

async function processar(contexto: ContextoRh, bytes: Uint8Array, funcao: Funcao): Promise<ResultadoDaImportacao> {
  const planilha = lerPlanilha(bytes);
  if (!planilha.ok) return planilha;
  const { validas } = planilha;
  const situacoes = await aplicar(contexto, validas.map(protegida(contexto)), funcao);
  if (!situacoes) {
    return { ok: false, motivo: "A lista mudou durante a gravação, e nada foi salvo. Confira o arquivo de novo." };
  }

  const contar = (situacao: Situacao) => situacoes.filter((atual) => atual === situacao).length;
  const recusadas = situacoes.flatMap((situacao, i) => {
    const motivo = RECUSAS[situacao];
    return motivo ? [{ linha: validas[i]!.linha, motivo }] : [];
  });
  return {
    ok: true,
    resumo: {
      novas: contar("nova"),
      atualizadas: contar("atualizada"),
      aConfirmar: contar("a_confirmar"),
      semEmail: situacoes.filter((situacao, i) => situacao === "nova" && !validas[i]!.email).length,
      semMudanca: contar("igual"),
      comErro: [...planilha.comErro, ...recusadas].sort((a, b) => a.linha - b.linha),
      colunasIgnoradas: planilha.colunasIgnoradas,
    },
  };
}

export type DadosDaPessoa = { email: string; cpf: string };
export type ResultadoDaPessoa =
  | { ok: true; situacao: "nova" | "atualizada" | "a_confirmar" | "igual" }
  | { ok: false; erros: Partial<Record<keyof DadosDaPessoa, string>> };

/** Cadastra uma pessoa com as mesmas regras da planilha. E-mail em branco: ela entra pelo convite da empresa. */
export async function cadastrarColaborador(contexto: ContextoRh, dados: DadosDaPessoa): Promise<ResultadoDaPessoa> {
  const email = normalizarEmail(dados.email);
  const cpf = normalizarCpf(dados.cpf);
  const emailErrado = !email && dados.email.trim() !== "";
  if (emailErrado || !cpf) {
    return {
      ok: false,
      erros: {
        ...(emailErrado && { email: ERRO_DO_EMAIL }),
        ...(!cpf && { cpf: ERRO_DO_CPF }),
      },
    };
  }
  const situacao = (await aplicar(contexto, [{ email, cpf }].map(protegida(contexto)), "importar_colaboradores"))?.[0];
  if (!situacao || situacao === "email_em_uso") return { ok: false, erros: { email: RECUSAS.email_em_uso } };
  if (situacao === "desligada") return { ok: false, erros: { cpf: RECUSAS.desligada } };
  return { ok: true, situacao };
}

/**
 * Corrige o e-mail de quem já está na lista, sem pedir o CPF de novo. Valem as regras da planilha: quem já tem acesso
 * precisa confirmar. Informar o e-mail atual cancela o pedido que estiver aberto. Null: a pessoa não é desta empresa.
 */
export async function corrigirEmail(
  contexto: ContextoRh,
  id: string,
  digitado: string,
): Promise<{ ok: true; situacao: "atualizada" | "a_confirmar" | "igual" } | { ok: false; erro: string } | null> {
  const email = normalizarEmail(digitado);
  if (!email) return { ok: false, erro: ERRO_DO_EMAIL };
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ cpf: Buffer }>("SELECT cpf_hmac AS cpf FROM colaborador WHERE empresa_id = ctx_empresa() AND id::text = $1", [
      semNulo(id),
    ]),
  );
  if (!rows[0]) return null;
  const situacao = (await aplicar(contexto, [{ email, cpf: rows[0].cpf }], "importar_colaboradores"))?.[0];
  if (situacao === "atualizada" || situacao === "a_confirmar" || situacao === "igual") return { ok: true, situacao };
  return { ok: false, erro: RECUSAS[situacao ?? "email_em_uso"] ?? RECUSAS.email_em_uso! };
}

type PessoaProtegida = { email: string | null; cpf: Buffer };
const protegida =
  (contexto: ContextoRh) =>
  ({ email, cpf }: { email: string | null; cpf: string }): PessoaProtegida => ({ email, cpf: protegerCpf(cpf, contexto.empresaId) });

/** Devolve a situação de cada pessoa, na ordem recebida. Null: outra gravação usou um dos e-mails, e nada foi salvo. */
async function aplicar(contexto: ContextoRh, pessoas: PessoaProtegida[], funcao: Funcao): Promise<Situacao[] | null> {
  let situacoes: Situacao[];
  try {
    situacoes = await comContexto(contexto, async (banco) => {
      const { rows } = await banco.query<{ situacao: Situacao }>(`SELECT * FROM ${funcao}($1, $2) ORDER BY posicao`, [
        pessoas.map(({ email }) => email),
        pessoas.map(({ cpf }) => cpf),
      ]);
      const situacoes = rows.map(({ situacao }) => situacao);
      if (funcao === "importar_colaboradores") {
        const gravadas = situacoes.filter((situacao) => situacao === "nova" || situacao === "atualizada");
        await registrarImportacao(banco, gravadas.length);
      }
      return situacoes;
    });
  } catch (erro) {
    // O erro original do banco traz o e-mail no detalhe; por isso não segue adiante.
    if ((erro as { code?: string }).code === "23505") return null;
    throw erro;
  }
  // Fora da transação: a mensagem só sai depois que o pedido está gravado.
  if (funcao === "importar_colaboradores" && situacoes.includes("a_confirmar")) await avisarTrocas(contexto);
  return situacoes;
}
