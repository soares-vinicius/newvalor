import type { ContextoDaFolha, ContextoRh, QuemCuidaDaLista } from "@/acesso/contexto";
import { registrarImportacao } from "@/auditoria/registrar";
import { comContexto } from "@/banco/conexao";
import { normalizarEmail } from "@/comum/email";
import { semNulo } from "@/comum/texto";
import { ERRO_DO_CPF, normalizarCpf, protegerCpf } from "./cpf";
import { lerEnvioDaFolha, lerPlanilha, type LinhaComErro, type Planilha } from "./ler-planilha";
import { ERRO_DA_MATRICULA, normalizarMatricula } from "./matricula";
import { avisarTrocas } from "./troca-de-email";

export type Resumo = {
  novas: number;
  atualizadas: number;
  aConfirmar: number;
  /** Entre as novas, quem vai entrar pelo convite da empresa. */
  semEmail: number;
  semMudanca: number;
  /** Matrículas novas ou trocadas, inclusive de quem não mudou em mais nada. */
  matriculas: number;
  comErro: LinhaComErro[];
  colunasIgnoradas: number;
};
export type ResultadoDaImportacao = { ok: true; resumo: Resumo } | { ok: false; motivo: string };

type Situacao = "nova" | "atualizada" | "igual" | "desligada" | "email_em_uso" | "a_confirmar";
type Funcao = "conferir_colaboradores" | "importar_colaboradores";

const MUDOU = "A lista mudou durante a gravação, e nada foi salvo. Confira o arquivo de novo.";
const MATRICULA_EM_USO = "Esta matrícula já é de outra pessoa da empresa.";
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
  const resumo = await gravar(contexto, planilha, funcao);
  return resumo ? { ok: true, resumo } : { ok: false, motivo: MUDOU };
}

export type ResumoDaFolha = Pick<Resumo, "novas" | "atualizadas" | "aConfirmar" | "semMudanca" | "comErro"> & { desligadas: number };
export type ResultadoDaFolha = { ok: true; resumo: ResumoDaFolha } | { ok: false; motivo: string; tentarDeNovo: boolean };

/**
 * Recebe a lista do sistema de folha, com as regras da planilha, e desliga quem veio como “desligado”.
 * Quem não está no arquivo não muda. Com `soConferir`, só calcula.
 * O desligamento é gravado antes e à parte: um problema no resto da lista não segura o acesso de quem saiu.
 */
export async function receberDaFolha(
  contexto: ContextoDaFolha,
  bytes: Uint8Array,
  soConferir: boolean,
): Promise<ResultadoDaFolha> {
  const envio = lerEnvioDaFolha(bytes);
  if (!envio.ok) return { ...envio, tentarDeNovo: false };
  const cpfs = envio.desligar.map((cpf) => protegerCpf(cpf, contexto.empresaId));
  const { rowCount } = await comContexto(contexto, (banco) =>
    banco.query(
      soConferir
        ? "SELECT 1 FROM colaborador WHERE empresa_id = ctx_empresa() AND cpf_hmac = ANY($1) AND situacao <> 'desligado'"
        : "UPDATE colaborador SET situacao = 'desligado' WHERE empresa_id = ctx_empresa() AND cpf_hmac = ANY($1) AND situacao <> 'desligado'",
      [cpfs],
    ),
  );
  const resumo = await gravar(contexto, envio, soConferir ? "conferir_colaboradores" : "importar_colaboradores");
  if (!resumo) return { ok: false, motivo: "A lista mudou durante a gravação. Envie o arquivo de novo.", tentarDeNovo: true };
  const { novas, atualizadas, aConfirmar, semMudanca, comErro } = resumo;
  const desligadas = rowCount ?? 0;
  if (!soConferir) {
    await comContexto(contexto, (banco) =>
      banco.query(
        `UPDATE ligacao_da_folha SET recebida_em = now(), novas = $1, atualizadas = $2, desligadas = $3, com_erro = $4
          WHERE empresa_id = ctx_empresa() AND id = $5`,
        [novas, atualizadas + aConfirmar, desligadas, comErro.length, contexto.usuarioId],
      ),
    );
  }
  return { ok: true, resumo: { novas, atualizadas, aConfirmar, desligadas, semMudanca, comErro } };
}

/** Null: a lista mudou no meio, e nada foi salvo. */
async function gravar(contexto: QuemCuidaDaLista, planilha: Extract<Planilha, { ok: true }>, funcao: Funcao): Promise<Resumo | null> {
  const lidas = planilha.validas.map((lida) => ({ ...lida, ...protegida(contexto)(lida) }));
  const atuais = await compararMatriculas(contexto, lidas);
  const validas = lidas.filter((_, i) => !atuais[i]!.emUso);
  const comMatriculaEmUso = lidas.filter((_, i) => atuais[i]!.emUso).map(({ linha }) => ({ linha, motivo: MATRICULA_EM_USO }));
  const situacoes = await aplicar(contexto, validas, funcao);
  if (!situacoes) return null;
  const mudou = atuais.filter(({ emUso }) => !emUso).map(({ muda }) => muda);

  const contar = (situacao: Situacao) => situacoes.filter((atual) => atual === situacao).length;
  const recusadas = situacoes.flatMap((situacao, i) => {
    const motivo = RECUSAS[situacao];
    return motivo ? [{ linha: validas[i]!.linha, motivo }] : [];
  });
  return {
    novas: contar("nova"),
    atualizadas: contar("atualizada"),
    aConfirmar: contar("a_confirmar"),
    semEmail: situacoes.filter((situacao, i) => situacao === "nova" && !validas[i]!.email).length,
    semMudanca: contar("igual"),
    matriculas: situacoes.filter((situacao, i) => mudou[i] && !RECUSAS[situacao]).length,
    comErro: [...planilha.comErro, ...comMatriculaEmUso, ...recusadas].sort((a, b) => a.linha - b.linha),
    colunasIgnoradas: planilha.colunasIgnoradas,
  };
}

export type DadosDaPessoa = { email: string; cpf: string; matricula?: string };
export type ResultadoDaPessoa =
  | { ok: true; situacao: "nova" | "atualizada" | "a_confirmar" | "igual" | "matricula" }
  | { ok: false; erros: Partial<Record<keyof DadosDaPessoa, string>> };

/** Cadastra uma pessoa com as mesmas regras da planilha. E-mail em branco: ela entra pelo convite da empresa. */
export async function cadastrarColaborador(contexto: ContextoRh, dados: DadosDaPessoa): Promise<ResultadoDaPessoa> {
  const email = normalizarEmail(dados.email);
  const cpf = normalizarCpf(dados.cpf);
  const emailErrado = !email && dados.email.trim() !== "";
  const digitada = dados.matricula ?? "";
  const matricula = normalizarMatricula(digitada);
  const matriculaErrada = !matricula && digitada.trim() !== "";
  if (emailErrado || matriculaErrada || !cpf) {
    return {
      ok: false,
      erros: {
        ...(emailErrado && { email: ERRO_DO_EMAIL }),
        ...(!cpf && { cpf: ERRO_DO_CPF }),
        ...(matriculaErrada && { matricula: ERRO_DA_MATRICULA }),
      },
    };
  }
  const pessoa = protegida(contexto)({ email, cpf, matricula });
  const [atual] = await compararMatriculas(contexto, [pessoa]);
  if (atual!.emUso) return { ok: false, erros: { matricula: MATRICULA_EM_USO } };
  const situacao = (await aplicar(contexto, [pessoa], "importar_colaboradores"))?.[0];
  if (!situacao || situacao === "email_em_uso") return { ok: false, erros: { email: RECUSAS.email_em_uso } };
  if (situacao === "desligada") return { ok: false, erros: { cpf: RECUSAS.desligada } };
  return { ok: true, situacao: situacao === "igual" && atual!.muda ? "matricula" : situacao };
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
  const situacao = (await aplicar(contexto, [{ email, cpf: rows[0].cpf, matricula: null }], "importar_colaboradores"))?.[0];
  if (situacao === "atualizada" || situacao === "a_confirmar" || situacao === "igual") return { ok: true, situacao };
  return { ok: false, erro: RECUSAS[situacao ?? "email_em_uso"] ?? RECUSAS.email_em_uso! };
}

type PessoaProtegida = { email: string | null; cpf: Buffer; matricula: string | null };
const protegida =
  (contexto: QuemCuidaDaLista) =>
  ({ email, cpf, matricula }: Omit<PessoaProtegida, "cpf"> & { cpf: string }): PessoaProtegida => ({
    email,
    cpf: protegerCpf(cpf, contexto.empresaId),
    matricula,
  });

type Matricula = { emUso: boolean; muda: boolean };

/** Na ordem recebida: se a matrícula já é de outra pessoa e se é diferente da que está gravada. Em branco, nada muda. */
async function compararMatriculas(contexto: QuemCuidaDaLista, pessoas: PessoaProtegida[]): Promise<Matricula[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<Matricula>(
      `SELECT EXISTS (SELECT 1 FROM colaborador o WHERE o.empresa_id = ctx_empresa() AND o.matricula = l.matricula AND o.cpf_hmac <> l.cpf) AS "emUso",
              l.matricula IS NOT NULL AND l.matricula IS DISTINCT FROM c.matricula AS muda
         FROM unnest($1::bytea[], $2::text[]) WITH ORDINALITY AS l (cpf, matricula, posicao)
         LEFT JOIN colaborador c ON c.empresa_id = ctx_empresa() AND c.cpf_hmac = l.cpf AND c.titular_id IS NULL
        ORDER BY l.posicao`,
      [pessoas.map(({ cpf }) => cpf), pessoas.map(({ matricula }) => matricula)],
    ),
  );
  return rows;
}

/** Devolve a situação de cada pessoa, na ordem recebida. Null: outra gravação usou um dos e-mails ou matrículas, e nada foi salvo. */
async function aplicar(contexto: QuemCuidaDaLista, pessoas: PessoaProtegida[], funcao: Funcao): Promise<Situacao[] | null> {
  let situacoes: Situacao[];
  try {
    situacoes = await comContexto(contexto, async (banco) => {
      const { rows } = await banco.query<{ situacao: Situacao }>(`SELECT * FROM ${funcao}($1, $2) ORDER BY posicao`, [
        pessoas.map(({ email }) => email),
        pessoas.map(({ cpf }) => cpf),
      ]);
      const situacoes = rows.map(({ situacao }) => situacao);
      if (funcao === "importar_colaboradores") {
        const comMatricula = pessoas.filter(({ matricula }, i) => matricula && !RECUSAS[situacoes[i]!]);
        await banco.query(
          `UPDATE colaborador c SET matricula = l.matricula FROM unnest($1::bytea[], $2::text[]) AS l (cpf, matricula)
            WHERE c.empresa_id = ctx_empresa() AND c.cpf_hmac = l.cpf AND c.titular_id IS NULL AND c.matricula IS DISTINCT FROM l.matricula`,
          [comMatricula.map(({ cpf }) => cpf), comMatricula.map(({ matricula }) => matricula)],
        );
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
