import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { escreverCentavos } from "@/comum/formatar";
import { semNulo } from "@/comum/texto";
import { trocarResponsavel } from "@/entrada/responsavel";
import { conferirEmpresa, erroDeRepetido, type DadosDaEmpresa, type ErrosDaEmpresa } from "./cadastrar-empresa";
import { enviarConvite } from "./convite";

export type ResultadoDaEdicao =
  /** "conviteEnviado" só vem quando o RH mudou. */
  | { ok: true; conviteEnviado?: boolean }
  | { ok: false; erros: ErrosDaEmpresa }
  | { ok: false; inexistente: true };

/** Null se não existe. */
export async function buscarParaEditar(contexto: ContextoAdmin, empresaId: string): Promise<DadosDaEmpresa | null> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<Omit<DadosDaEmpresa, "preco"> & { preco: number | null }>(
      `SELECT nome, cnpj, preco_centavos AS preco,
              coalesce((SELECT u.email FROM usuario u WHERE u.empresa_id = e.id AND u.papel = 'rh'
                         ORDER BY u.criado_em, u.id LIMIT 1), '') AS "emailDoRh"
         FROM empresa e WHERE id::text = $1`,
      [semNulo(empresaId)],
    ),
  );
  if (!rows[0]) return null;
  const { preco, ...dados } = rows[0];
  return { ...dados, preco: preco === null ? "" : escreverCentavos(preco) };
}

/** Trocar o e-mail do RH passa o acesso para outra pessoa: a anterior sai na hora. */
export async function editarEmpresa(
  contexto: ContextoAdmin,
  empresaId: string,
  digitado: DadosDaEmpresa,
): Promise<ResultadoDaEdicao> {
  const conferida = conferirEmpresa(digitado);
  if (!conferida.ok) return conferida;
  const { nome, cnpj, email, preco } = conferida;
  let editada: { trocou: boolean; ativa: boolean } | null;
  try {
    editada = await comContexto(contexto, async (banco) => {
      const { rows } = await banco.query<{ id: string; ativa: boolean }>(
        "UPDATE empresa SET nome = $2, cnpj = $3, preco_centavos = $4 WHERE id::text = $1 RETURNING id, situacao = 'ativa' AS ativa",
        [empresaId, nome, cnpj, preco],
      );
      if (!rows[0]) return null;
      const { id, ativa } = rows[0];
      await banco.query(
        "INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id) VALUES ($1, ctx_ator(), 'empresa.editada', $1)",
        [id],
      );
      return { ativa, trocou: await trocarResponsavel(banco, { papel: "rh", empresaId: id }, email) };
    });
  } catch (erro) {
    return { ok: false, erros: erroDeRepetido(erro) };
  }
  if (!editada) return { ok: false, inexistente: true };
  // Empresa suspensa não dá acesso: o convite sai quando ela voltar, pelo botão de reenviar.
  if (!editada.trocou || !editada.ativa) return { ok: true };
  return { ok: true, conviteEnviado: await enviarConvite({ empresa: nome, email }) };
}

/** Suspender corta na hora o RH e os funcionários; nada é apagado. Devolve false se nada mudou. */
export async function mudarSituacaoDaEmpresa(contexto: ContextoAdmin, empresaId: string, ativa: boolean): Promise<boolean> {
  return comContexto(contexto, async (banco) => {
    const { rows } = await banco.query<{ id: string }>(
      `UPDATE empresa SET situacao = $2::situacao_empresa
        WHERE id::text = $1 AND situacao <> $2::situacao_empresa RETURNING id`,
      [empresaId, ativa ? "ativa" : "suspensa"],
    );
    if (!rows[0]) return false;
    await banco.query("INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id) VALUES ($1, ctx_ator(), $2, $1)", [
      rows[0].id,
      ativa ? "empresa.reativada" : "empresa.suspensa",
    ]);
    return true;
  });
}
