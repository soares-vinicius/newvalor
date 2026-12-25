import type { ContextoAdmin, ContextoParceiro } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarEmail } from "@/comum/email";
import { normalizarNome } from "@/comum/nome";
import { enviarConvite } from "./convite";

export type MarcaNaLista = { id: string; nome: string; ativa: boolean; emailDoParceiro: string | null; lojas: number };
export type DadosDaMarca = { nome: string; emailDoParceiro: string };
export type CampoDaMarca = keyof DadosDaMarca;
export type ResultadoDoCadastro =
  | { ok: true; conviteEnviado: boolean }
  | { ok: false; erros: Partial<Record<CampoDaMarca, "invalido" | "repetido">> };

const REPETIDO: Record<string, CampoDaMarca> = { marca_nome: "nome", usuario_email: "emailDoParceiro" };

/** Cria a marca e o acesso do Parceiro juntos; se um falhar, nenhum é gravado. */
export async function cadastrarMarca(contexto: ContextoAdmin, dados: DadosDaMarca): Promise<ResultadoDoCadastro> {
  const nome = normalizarNome(dados.nome);
  const email = normalizarEmail(dados.emailDoParceiro);
  if (!nome || !email) {
    return { ok: false, erros: { ...(!nome && { nome: "invalido" }), ...(!email && { emailDoParceiro: "invalido" }) } };
  }
  try {
    await comContexto(contexto, async (banco) => {
      const { rows } = await banco.query<{ id: string }>("INSERT INTO marca (nome) VALUES ($1) RETURNING id", [nome]);
      const marcaId = rows[0]!.id;
      await banco.query("INSERT INTO usuario (email, papel, marca_id) VALUES ($1, 'parceiro', $2)", [email, marcaId]);
      await banco.query(
        "INSERT INTO registro_auditoria (ator, acao, alvo_id) VALUES (ctx_ator(), 'marca.cadastrada', $1)",
        [marcaId],
      );
    });
  } catch (erro) {
    const { code, constraint } = erro as { code?: string; constraint?: string };
    const campo = code === "23505" && constraint ? REPETIDO[constraint] : undefined;
    if (campo) return { ok: false, erros: { [campo]: "repetido" } };
    throw erro;
  }
  return { ok: true, conviteEnviado: await enviarConvite({ marca: nome, email }) };
}

export async function listarMarcas(contexto: ContextoAdmin): Promise<MarcaNaLista[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<MarcaNaLista>(
      `SELECT m.id, m.nome, m.situacao = 'ativa' AS ativa,
              (SELECT u.email FROM usuario u WHERE u.marca_id = m.id ORDER BY u.criado_em LIMIT 1) AS "emailDoParceiro",
              (SELECT count(*)::int FROM loja l WHERE l.marca_id = m.id) AS lojas
         FROM marca m ORDER BY lower(m.nome)`,
    ),
  );
  return rows;
}

/** Inativar esconde as ofertas e corta o acesso do Parceiro na hora. Devolve false se nada mudou. */
export async function mudarSituacao(contexto: ContextoAdmin, marcaId: string, ativa: boolean): Promise<boolean> {
  return comContexto(contexto, async (banco) => {
    const { rowCount } = await banco.query(
      "UPDATE marca SET situacao = $2::situacao_marca WHERE id::text = $1 AND situacao <> $2::situacao_marca",
      [marcaId, ativa ? "ativa" : "inativa"],
    );
    if (!rowCount) return false;
    await banco.query("INSERT INTO registro_auditoria (ator, acao, alvo_id) VALUES (ctx_ator(), $1, $2)", [
      ativa ? "marca.reativada" : "marca.inativada",
      marcaId,
    ]);
    return true;
  });
}

export async function buscarNomeDaMarca(contexto: ContextoParceiro): Promise<string> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ nome: string }>("SELECT nome FROM marca WHERE id = ctx_marca()"),
  );
  return rows[0]?.nome ?? "";
}
