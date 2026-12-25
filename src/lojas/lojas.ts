import type { ContextoParceiro } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarNome } from "@/comum/nome";
import { gerarCodigo, protegerCodigo } from "./codigo";

export type Loja = { id: string; nome: string; cidade: string };
export type DadosDaLoja = { nome: string; cidade: string };
export type ResultadoDaLoja =
  | { ok: true; codigo: string }
  | { ok: false; erros: Partial<Record<keyof DadosDaLoja, "invalido" | "repetido">> };

export async function listarLojas(contexto: ContextoParceiro): Promise<Loja[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<Loja>("SELECT id, nome, cidade FROM loja WHERE marca_id = ctx_marca() ORDER BY cidade, nome"),
  );
  return rows;
}

/** O código aparece só nesta resposta; no banco fica o resumo dele. */
export async function cadastrarLoja(contexto: ContextoParceiro, dados: DadosDaLoja): Promise<ResultadoDaLoja> {
  const nome = normalizarNome(dados.nome);
  const cidade = normalizarNome(dados.cidade);
  if (!nome || !cidade) {
    return { ok: false, erros: { ...(!nome && { nome: "invalido" }), ...(!cidade && { cidade: "invalido" }) } };
  }
  const codigo = gerarCodigo();
  try {
    await comContexto(contexto, async (banco) => {
      const { rows } = await banco.query<{ id: string }>(
        "INSERT INTO loja (marca_id, nome, cidade, codigo_hash) VALUES (ctx_marca(), $1, $2, $3) RETURNING id",
        [nome, cidade, protegerCodigo(codigo)],
      );
      await banco.query(
        "INSERT INTO registro_auditoria (ator, acao, alvo_id) VALUES (ctx_ator(), 'loja.cadastrada', $1)",
        [rows[0]!.id],
      );
    });
  } catch (erro) {
    const { code, constraint } = erro as { code?: string; constraint?: string };
    if (code === "23505" && constraint === "loja_nome") return { ok: false, erros: { nome: "repetido" } };
    throw erro;
  }
  return { ok: true, codigo };
}

/** Cria outro código e invalida o anterior. Null se a loja não é desta marca. */
export async function trocarCodigo(contexto: ContextoParceiro, lojaId: string): Promise<string | null> {
  const codigo = gerarCodigo();
  return comContexto(contexto, async (banco) => {
    const { rowCount } = await banco.query(
      "UPDATE loja SET codigo_hash = $2 WHERE marca_id = ctx_marca() AND id::text = $1",
      [lojaId, protegerCodigo(codigo)],
    );
    if (!rowCount) return null;
    await banco.query(
      "INSERT INTO registro_auditoria (ator, acao, alvo_id) VALUES (ctx_ator(), 'loja.codigo_trocado', $1)",
      [lojaId],
    );
    return codigo;
  });
}
