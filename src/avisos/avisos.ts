import type { PoolClient } from "pg";
import type { ContextoAdmin, ContextoColaborador } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { VALIDAS } from "@/ofertas/buscar";
import { enderecoConhecido, enviarAviso } from "./enviar";

/** Só para a tela. Quem limita é a função separar_avisos, no banco: mude nos dois lugares. */
export const AVISOS_POR_SEMANA = 2;
const APARELHOS_POR_PESSOA = 10;
const ENVIOS_JUNTOS = 50;

export type Aviso = { titulo: string; texto: string; endereco: string };

/** Manda um aviso de confirmação na hora: se ele não sair, os avisos não ficam ligados e a pessoa sabe. */
export async function ligarAparelho(contexto: ContextoColaborador, endereco: string): Promise<boolean> {
  if (!enderecoConhecido(endereco)) return false;
  await comContexto(contexto, async (banco) => {
    await banco.query(
      `INSERT INTO aparelho_com_aviso (colaborador_id, empresa_id, endereco) VALUES (ctx_colaborador(), ctx_empresa(), $1)
       ON CONFLICT DO NOTHING`,
      [endereco],
    );
    await banco.query(
      `DELETE FROM aparelho_com_aviso WHERE endereco IN (
         SELECT endereco FROM aparelho_com_aviso ORDER BY ligado_em DESC OFFSET ${APARELHOS_POR_PESSOA})`,
    );
  });
  if ((await enviarAviso(endereco)) === "enviado") return true;
  await desligarAparelho(contexto, endereco);
  return false;
}

export async function desligarAparelho(contexto: ContextoColaborador, endereco: string): Promise<void> {
  await comContexto(contexto, (banco) => banco.query("DELETE FROM aparelho_com_aviso WHERE endereco = $1", [endereco]));
}

export async function aparelhoLigado(contexto: ContextoColaborador, endereco: string): Promise<boolean> {
  const { rowCount } = await comContexto(contexto, (banco) =>
    banco.query("SELECT 1 FROM aparelho_com_aviso WHERE endereco = $1", [endereco]),
  );
  return rowCount === 1;
}

/** O que o aparelho mostra ao receber um aviso. "banco" já vem com o contexto da pessoa. Null se ele não é da pessoa que está com a conta aberta. */
export async function montarAviso(banco: PoolClient, endereco: string): Promise<Aviso | null> {
  const { rows: aparelho } = await banco.query<{ confirmacao: boolean }>(
    `SELECT v.ultimo IS NULL OR v.ultimo < a.ligado_em AS confirmacao
       FROM aparelho_com_aviso a LEFT JOIN aviso_enviado v ON v.colaborador_id = a.colaborador_id
      WHERE a.endereco = $1`,
    [endereco],
  );
  if (!aparelho[0]) return null;
  if (aparelho[0].confirmacao) {
    return {
      titulo: "Avisos ligados",
      texto: `Chegam até ${AVISOS_POR_SEMANA} por semana, só das lojas que você escolheu.`,
      endereco: "/clube/favoritos",
    };
  }
  // As que entraram no ar desde o aviso anterior a este.
  const { rows: novas } = await banco.query<{ id: string; titulo: string; marca: string }>(
    `SELECT o.id, o.titulo, m.nome AS marca ${VALIDAS} AND EXISTS (
       SELECT 1 FROM favorito_marca f JOIN aparelho_com_aviso a USING (colaborador_id) JOIN aviso_enviado v USING (colaborador_id)
        WHERE f.marca_id = o.marca_id AND f.avisar_desde IS NOT NULL AND a.endereco = $1
          AND greatest(o.inicio, o.publicada_em) > greatest(f.avisar_desde, a.ligado_em, v.penultimo))
      ORDER BY greatest(o.inicio, o.publicada_em) DESC, o.id`,
    [endereco],
  );
  if (novas.length === 1) return { titulo: novas[0]!.marca, texto: novas[0]!.titulo, endereco: `/clube/${novas[0]!.id}` };
  return {
    titulo: novas.length ? `${novas.length} promoções novas` : "Novidades no clube",
    texto: novas.length ? [...new Set(novas.map(({ marca }) => marca))].join(", ") : "Veja as promoções das suas lojas favoritas.",
    endereco: "/clube/favoritos",
  };
}

/** Chame depois que uma promoção entrar no ar. */
export async function avisarNovidades(contexto: ContextoAdmin): Promise<void> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ endereco: string }>("SELECT separar_avisos AS endereco FROM separar_avisos()"),
  );
  const sumiram: string[] = [];
  for (let i = 0; i < rows.length; i += ENVIOS_JUNTOS) {
    await Promise.all(
      rows.slice(i, i + ENVIOS_JUNTOS).map(async ({ endereco }) => {
        if ((await enviarAviso(endereco)) === "sumiu") sumiram.push(endereco);
      }),
    );
  }
  if (sumiram.length > 0) await comContexto(contexto, (banco) => banco.query("SELECT esquecer_aparelhos($1)", [sumiram]));
}
