import { randomBytes } from "node:crypto";
import type { ContextoColaborador } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarNome } from "@/comum/nome";
import { semNulo } from "@/comum/texto";
import { variavel } from "@/config/ambiente";

/** Convite sem resposta também ocupa lugar. */
export const FAMILIARES_POR_PESSOA = 3;
export const TAMANHO_DO_APELIDO = 40;

/** O funcionário vê só o nome que ele mesmo escreveu e se a pessoa já entrou. Nem e-mail, nem cupons. */
export type Familiar = {
  id: string;
  apelido: string;
  /** Null: a pessoa já entrou, e o endereço não vale mais. */
  convite: { endereco: string; expiraEm: Date; vencido: boolean } | null;
};

export async function listarFamiliares(contexto: ContextoColaborador): Promise<Familiar[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ id: string; apelido: string; codigo: string | null; expiraEm: Date; vencido: boolean }>(
      `SELECT id, apelido, codigo, expira_em AS "expiraEm", expira_em <= now() AS vencido FROM convite_familiar
        WHERE empresa_id = ctx_empresa() AND titular_id = ctx_colaborador() ORDER BY criado_em, id`,
    ),
  );
  return rows.map(({ id, apelido, codigo, expiraEm, vencido }) => ({
    id,
    apelido,
    convite: codigo ? { endereco: new URL(`/familia/${codigo}`, variavel("SITE_URL")).href, expiraEm, vencido } : null,
  }));
}

export type ResultadoDoFamiliar = "ok" | "apelido_invalido" | "limite";

export async function convidarFamiliar(contexto: ContextoColaborador, digitado: string): Promise<ResultadoDoFamiliar> {
  const apelido = normalizarNome(semNulo(digitado));
  if (!apelido || apelido.length > TAMANHO_DO_APELIDO || /[0-9]/.test(apelido)) return "apelido_invalido";
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ convidou: boolean }>("SELECT convidar_familiar($1, $2, $3) AS convidou", [
      apelido,
      randomBytes(10).toString("hex"),
      FAMILIARES_POR_PESSOA,
    ]),
  );
  return rows[0]!.convidou ? "ok" : "limite";
}

/** Cancela o convite ou, se a pessoa já entrou, tira o acesso dela na hora. False se já não estava na lista. */
export async function removerFamiliar(contexto: ContextoColaborador, id: string): Promise<boolean> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ removeu: boolean }>("SELECT remover_familiar($1) AS removeu", [semNulo(id)]),
  );
  return rows[0]!.removeu;
}

/** O próprio familiar deixa o clube. O banco apaga o acesso, o perfil e o e-mail dele na mesma transação. */
export async function sairDoClube(contexto: ContextoColaborador): Promise<void> {
  await comContexto(contexto, (banco) =>
    banco.query(
      `UPDATE colaborador SET situacao = 'desligado'
        WHERE empresa_id = ctx_empresa() AND id = ctx_colaborador() AND titular_id IS NOT NULL AND situacao <> 'desligado'`,
    ),
  );
}
