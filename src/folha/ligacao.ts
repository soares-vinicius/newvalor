import { createHash, randomBytes } from "node:crypto";
import type { ContextoDaFolha, ContextoRh } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { conexoesDaEntrada } from "@/entrada/autenticacao";

export type Ligacao = {
  criadaEm: Date;
  /** Null: ainda não chegou nenhuma lista com a chave atual. */
  ultimo: { em: Date; novas: number; atualizadas: number; desligadas: number; comErro: number } | null;
};

/** Null: a ligação está desligada. */
export async function buscarLigacao(contexto: ContextoRh): Promise<Ligacao | null> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ criadaEm: Date; em: Date | null; novas: number; atualizadas: number; desligadas: number; comErro: number }>(
      `SELECT criada_em AS "criadaEm", recebida_em AS em, novas, atualizadas, desligadas, com_erro AS "comErro"
         FROM ligacao_da_folha WHERE empresa_id = ctx_empresa()`,
    ),
  );
  if (!rows[0]) return null;
  const { criadaEm, em, ...numeros } = rows[0];
  return { criadaEm, ultimo: em && { em, ...numeros } };
}

/** A chave é sorteada com 256 bits, então um resumo simples basta para guardá-la. */
const resumir = (chave: string) => createHash("sha256").update(chave).digest();

/** Cria a chave, ou troca a que existe: a anterior para na hora. É a única vez em que a chave aparece. */
export async function criarChave(contexto: ContextoRh): Promise<string> {
  const chave = `folha_${randomBytes(32).toString("base64url")}`;
  await comContexto(contexto, async (banco) => {
    // Uma troca por vez: duas ao mesmo tempo disputariam a mesma linha.
    await banco.query("SELECT pg_advisory_xact_lock(hashtext('ligacao-da-folha:' || ctx_empresa()))");
    const { rowCount } = await banco.query("DELETE FROM ligacao_da_folha WHERE empresa_id = ctx_empresa()");
    await banco.query("INSERT INTO ligacao_da_folha (empresa_id, chave) VALUES (ctx_empresa(), $1)", [resumir(chave)]);
    await banco.query("INSERT INTO registro_auditoria (empresa_id, ator, acao) VALUES (ctx_empresa(), ctx_ator(), $1)", [
      rowCount ? "folha.trocada" : "folha.ligada",
    ]);
  });
  return chave;
}

/** False se já estava desligada. */
export async function desligarLigacao(contexto: ContextoRh): Promise<boolean> {
  return comContexto(contexto, async (banco) => {
    const { rowCount } = await banco.query("DELETE FROM ligacao_da_folha WHERE empresa_id = ctx_empresa()");
    if (!rowCount) return false;
    await banco.query(
      "INSERT INTO registro_auditoria (empresa_id, ator, acao) VALUES (ctx_empresa(), ctx_ator(), 'folha.desligada')",
    );
    return true;
  });
}

/** De qual empresa é a chave do cabeçalho Authorization. Null: chave errada, trocada ou de empresa suspensa. */
export async function reconhecerFolha(autorizacao: string | null): Promise<ContextoDaFolha | null> {
  const chave = autorizacao?.match(/^Bearer +(folha_[\w-]{43})$/i)?.[1];
  if (!chave) return null;
  const { rows } = await conexoesDaEntrada().query<{ id: string; empresa_id: string }>("SELECT * FROM ligacao_da_chave($1)", [
    resumir(chave),
  ]);
  return rows[0] ? { papel: "folha", usuarioId: rows[0].id, empresaId: rows[0].empresa_id } : null;
}
