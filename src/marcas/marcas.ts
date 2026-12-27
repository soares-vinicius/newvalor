import type { ContextoAdmin, ContextoParceiro } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarEmail } from "@/comum/email";
import { normalizarNome } from "@/comum/nome";
import { semNulo } from "@/comum/texto";
import { normalizarCnpj } from "@/empresas/cnpj";
import { trocarResponsavel } from "@/entrada/responsavel";
import { enviarConvite } from "./convite";

export type MarcaNaLista = { id: string; nome: string; cnpj: string | null; ativa: boolean; emailDoParceiro: string | null; lojas: number };
export type DadosDaMarca = { nome: string; cnpj: string; emailDoParceiro: string };
export type CampoDaMarca = keyof DadosDaMarca;
export type ErrosDaMarca = Partial<Record<CampoDaMarca, "invalido" | "repetido">>;
export type ResultadoDoCadastro =
  | { ok: true; conviteEnviado: boolean }
  | { ok: false; erros: ErrosDaMarca };
export type ResultadoDaEdicao =
  /** "conviteEnviado" só vem quando o Parceiro mudou. */
  | { ok: true; conviteEnviado?: boolean }
  | { ok: false; erros: ErrosDaMarca }
  | { ok: false; inexistente: true };

const REPETIDO: Record<string, CampoDaMarca> = { marca_nome: "nome", usuario_email: "emailDoParceiro" };

/** Mostra todos os campos com problema de uma vez. */
function conferirMarca(
  dados: DadosDaMarca,
): { ok: true; nome: string; cnpj: string; email: string } | { ok: false; erros: ErrosDaMarca } {
  const nome = normalizarNome(dados.nome);
  const cnpj = normalizarCnpj(dados.cnpj);
  const email = normalizarEmail(dados.emailDoParceiro);
  if (nome && cnpj && email) return { ok: true, nome, cnpj, email };
  return {
    ok: false,
    erros: {
      ...(!nome && { nome: "invalido" }),
      ...(!cnpj && { cnpj: "invalido" }),
      ...(!email && { emailDoParceiro: "invalido" }),
    },
  };
}

/** Diz qual campo já existe em outro cadastro. Qualquer outro erro segue adiante. */
function erroDeRepetido(erro: unknown): ErrosDaMarca {
  const { code, constraint } = erro as { code?: string; constraint?: string };
  const campo = code === "23505" && constraint ? REPETIDO[constraint] : undefined;
  if (!campo) throw erro;
  return { [campo]: "repetido" };
}

/** Cria a marca e o acesso do Parceiro juntos; se um falhar, nenhum é gravado. */
export async function cadastrarMarca(contexto: ContextoAdmin, dados: DadosDaMarca): Promise<ResultadoDoCadastro> {
  const conferida = conferirMarca(dados);
  if (!conferida.ok) return conferida;
  const { nome, cnpj, email } = conferida;
  try {
    await comContexto(contexto, async (banco) => {
      const { rows } = await banco.query<{ id: string }>(
        "INSERT INTO marca (nome, cnpj) VALUES ($1, $2) RETURNING id",
        [nome, cnpj],
      );
      const marcaId = rows[0]!.id;
      await banco.query("INSERT INTO usuario (email, papel, marca_id) VALUES ($1, 'parceiro', $2)", [email, marcaId]);
      await banco.query(
        "INSERT INTO registro_auditoria (ator, acao, alvo_id) VALUES (ctx_ator(), 'marca.cadastrada', $1)",
        [marcaId],
      );
    });
  } catch (erro) {
    return { ok: false, erros: erroDeRepetido(erro) };
  }
  return { ok: true, conviteEnviado: await enviarConvite({ marca: nome, email }) };
}

export async function listarMarcas(contexto: ContextoAdmin): Promise<MarcaNaLista[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<MarcaNaLista>(
      `SELECT m.id, m.nome, m.cnpj, m.situacao = 'ativa' AS ativa,
              (SELECT u.email FROM usuario u WHERE u.marca_id = m.id ORDER BY u.criado_em, u.id LIMIT 1) AS "emailDoParceiro",
              (SELECT count(*)::int FROM loja l WHERE l.marca_id = m.id) AS lojas
         FROM marca m ORDER BY lower(m.nome)`,
    ),
  );
  return rows;
}

/** Null se não existe. */
export async function buscarParaEditar(contexto: ContextoAdmin, marcaId: string): Promise<DadosDaMarca | null> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<DadosDaMarca>(
      `SELECT nome, coalesce(cnpj, '') AS cnpj,
              coalesce((SELECT u.email FROM usuario u WHERE u.marca_id = m.id ORDER BY u.criado_em, u.id LIMIT 1), '')
                AS "emailDoParceiro"
         FROM marca m WHERE id::text = $1`,
      [semNulo(marcaId)],
    ),
  );
  return rows[0] ?? null;
}

/** Trocar o e-mail do Parceiro passa o acesso para outra pessoa: a anterior sai na hora. */
export async function editarMarca(
  contexto: ContextoAdmin,
  marcaId: string,
  digitado: DadosDaMarca,
): Promise<ResultadoDaEdicao> {
  const conferida = conferirMarca(digitado);
  if (!conferida.ok) return conferida;
  const { nome, cnpj, email } = conferida;
  let editada: { trocou: boolean; ativa: boolean } | null;
  try {
    editada = await comContexto(contexto, async (banco) => {
      const { rows } = await banco.query<{ id: string; ativa: boolean }>(
        "UPDATE marca SET nome = $2, cnpj = $3 WHERE id::text = $1 RETURNING id, situacao = 'ativa' AS ativa",
        [marcaId, nome, cnpj],
      );
      if (!rows[0]) return null;
      const { id, ativa } = rows[0];
      await banco.query("INSERT INTO registro_auditoria (ator, acao, alvo_id) VALUES (ctx_ator(), 'marca.editada', $1)", [id]);
      return { ativa, trocou: await trocarResponsavel(banco, { papel: "parceiro", marcaId: id }, email) };
    });
  } catch (erro) {
    return { ok: false, erros: erroDeRepetido(erro) };
  }
  if (!editada) return { ok: false, inexistente: true };
  // Marca inativa não dá acesso: o convite sai quando ela voltar, pelo botão de reenviar.
  if (!editada.trocou || !editada.ativa) return { ok: true };
  return { ok: true, conviteEnviado: await enviarConvite({ marca: nome, email }) };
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
