import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarEmail } from "@/comum/email";
import { lerCentavos } from "@/comum/formatar";
import { normalizarNome } from "@/comum/nome";
import { normalizarCnpj } from "./cnpj";
import { enviarConvite } from "./convite";

export type DadosDaEmpresa = { nome: string; cnpj: string; emailDoRh: string; preco: string };
export type CampoDaEmpresa = keyof DadosDaEmpresa;
export type ErrosDaEmpresa = Partial<Record<CampoDaEmpresa, "invalido" | "repetido">>;
export type ResultadoDoCadastro =
  | { ok: true; conviteEnviado: boolean }
  | { ok: false; erros: ErrosDaEmpresa };

const REPETIDO: Record<string, CampoDaEmpresa> = { empresa_cnpj_key: "cnpj", usuario_email: "emailDoRh" };

/** Mostra todos os campos com problema de uma vez. */
export function conferirEmpresa(
  dados: DadosDaEmpresa,
): { ok: true; nome: string; cnpj: string; email: string; preco: number | null } | { ok: false; erros: ErrosDaEmpresa } {
  const nome = normalizarNome(dados.nome);
  const cnpj = normalizarCnpj(dados.cnpj);
  const email = normalizarEmail(dados.emailDoRh);
  // Em branco: ainda não combinado. O painel do RH só não mostra o retorno.
  const preco = lerCentavos(dados.preco);
  const precoErrado = !preco && dados.preco.trim() !== "";
  if (nome && cnpj && email && !precoErrado) return { ok: true, nome, cnpj, email, preco };
  return {
    ok: false,
    erros: {
      ...(!nome && { nome: "invalido" }),
      ...(!cnpj && { cnpj: "invalido" }),
      ...(!email && { emailDoRh: "invalido" }),
      ...(precoErrado && { preco: "invalido" }),
    },
  };
}

/** Diz qual campo já existe em outro cadastro. Qualquer outro erro segue adiante. */
export function erroDeRepetido(erro: unknown): ErrosDaEmpresa {
  const { code, constraint } = erro as { code?: string; constraint?: string };
  const campo = code === "23505" && constraint ? REPETIDO[constraint] : undefined;
  if (!campo) throw erro;
  return { [campo]: "repetido" };
}

/** Cria a empresa e o acesso do RH juntos; se um falhar, nenhum é gravado. */
export async function cadastrarEmpresa(contexto: ContextoAdmin, dados: DadosDaEmpresa): Promise<ResultadoDoCadastro> {
  const conferida = conferirEmpresa(dados);
  if (!conferida.ok) return conferida;
  const { nome, cnpj, email, preco } = conferida;

  try {
    await comContexto(contexto, async (banco) => {
      const { rows } = await banco.query<{ id: string }>(
        "INSERT INTO empresa (nome, cnpj, preco_centavos) VALUES ($1, $2, $3) RETURNING id",
        [nome, cnpj, preco],
      );
      const empresaId = rows[0]!.id;
      await banco.query("INSERT INTO usuario (email, papel, empresa_id) VALUES ($1, 'rh', $2)", [email, empresaId]);
      await banco.query(
        `INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
         VALUES ($1, ctx_ator(), 'empresa.cadastrada', $1)`,
        [empresaId],
      );
    });
  } catch (erro) {
    return { ok: false, erros: erroDeRepetido(erro) };
  }
  return { ok: true, conviteEnviado: await enviarConvite({ empresa: nome, email }) };
}
