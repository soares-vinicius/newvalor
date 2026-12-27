import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarNome } from "@/comum/nome";
import { semNulo } from "@/comum/texto";
import type { DadosDaLoja, Loja } from "./lojas";

export type ResultadoDaEdicao =
  | { ok: true }
  | { ok: false; erros: Partial<Record<keyof DadosDaLoja, "invalido" | "repetido">> }
  | { ok: false; inexistente: true };

/** Lojas de uma marca, para a equipe. */
export async function listarLojasDaMarca(contexto: ContextoAdmin, marcaId: string): Promise<Loja[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<Loja>("SELECT id, nome, cidade FROM loja WHERE marca_id::text = $1 ORDER BY cidade, nome", [semNulo(marcaId)]),
  );
  return rows;
}

/** Corrige nome e cidade. O código do atendente continua o mesmo. */
export async function editarLoja(
  contexto: ContextoAdmin,
  marcaId: string,
  lojaId: string,
  digitado: DadosDaLoja,
): Promise<ResultadoDaEdicao> {
  const nome = normalizarNome(digitado.nome);
  const cidade = normalizarNome(digitado.cidade);
  if (!nome || !cidade) {
    return { ok: false, erros: { ...(!nome && { nome: "invalido" }), ...(!cidade && { cidade: "invalido" }) } };
  }
  try {
    return await comContexto(contexto, async (banco) => {
      const { rowCount } = await banco.query(
        "UPDATE loja SET nome = $3, cidade = $4 WHERE marca_id::text = $1 AND id::text = $2",
        [marcaId, lojaId, nome, cidade],
      );
      if (!rowCount) return { ok: false, inexistente: true };
      await banco.query("INSERT INTO registro_auditoria (ator, acao, alvo_id) VALUES (ctx_ator(), 'loja.editada', $1)", [lojaId]);
      return { ok: true };
    });
  } catch (erro) {
    const { code, constraint } = erro as { code?: string; constraint?: string };
    if (code === "23505" && constraint === "loja_nome") return { ok: false, erros: { nome: "repetido" } };
    throw erro;
  }
}
