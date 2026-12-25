import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarEmail } from "@/comum/email";
import { normalizarCnpj } from "./cnpj";
import { enviarConvite } from "./convite";

export type DadosDaEmpresa = { nome: string; cnpj: string; emailDoRh: string };
export type CampoDaEmpresa = keyof DadosDaEmpresa;
export type ResultadoDoCadastro =
  | { ok: true; conviteEnviado: boolean }
  | { ok: false; erros: Partial<Record<CampoDaEmpresa, "invalido" | "repetido">> };

const REPETIDO: Record<string, CampoDaEmpresa> = { empresa_cnpj_key: "cnpj", usuario_email: "emailDoRh" };

/** Cria a empresa e o acesso do RH juntos; se um falhar, nenhum é gravado. */
export async function cadastrarEmpresa(contexto: ContextoAdmin, dados: DadosDaEmpresa): Promise<ResultadoDoCadastro> {
  const nome = dados.nome.trim().replace(/\s+/g, " ");
  const cnpj = normalizarCnpj(dados.cnpj);
  const email = normalizarEmail(dados.emailDoRh);
  if (!nome || nome.length > 120 || !cnpj || !email) {
    return {
      ok: false,
      erros: {
        ...((!nome || nome.length > 120) && { nome: "invalido" }),
        ...(!cnpj && { cnpj: "invalido" }),
        ...(!email && { emailDoRh: "invalido" }),
      },
    };
  }

  try {
    await comContexto(contexto, async (banco) => {
      const { rows } = await banco.query<{ id: string }>(
        "INSERT INTO empresa (nome, cnpj) VALUES ($1, $2) RETURNING id",
        [nome, cnpj],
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
    const { code, constraint } = erro as { code?: string; constraint?: string };
    const campo = code === "23505" && constraint ? REPETIDO[constraint] : undefined;
    if (campo) return { ok: false, erros: { [campo]: "repetido" } };
    throw erro;
  }
  return { ok: true, conviteEnviado: await enviarConvite({ empresa: nome, email }) };
}
