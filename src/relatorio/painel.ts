import type { PoolClient } from "pg";
import type { ContextoRh } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";

export type LinhaDoPainel = { categoria: string; pessoas: number; cupons: number; economia: number };
export type Painel = {
  /** Meses fechados, do mais recente para o mais antigo, como "2026-12". */
  meses: string[];
  mes: string | null;
  /** Null se a empresa tinha menos de 10 pessoas. `ativos` é null se menos de 10 ativaram a conta ou se faltam menos de 10. */
  adesao: { elegiveis: number; ativos: number | null } | null;
  /** Quanto a empresa pagou no mês. Null se a equipe não tinha informado o preço no fechamento. */
  custo: number | null;
  linhas: LinhaDoPainel[];
  total: { cupons: number; economia: number };
};

/** Lê só o que o fechamento gravou. Mês aberto ou desconhecido cai no último fechado. */
export async function lerPainel(banco: PoolClient, mesPedido?: string): Promise<Painel> {
  const fechados = await banco.query<{ mes: string }>(
    `SELECT to_char(mes, 'YYYY-MM') AS mes FROM (
       SELECT mes FROM adesao_mensal WHERE empresa_id = ctx_empresa()
       UNION SELECT mes FROM relatorio_mensal WHERE empresa_id = ctx_empresa()) m ORDER BY 1 DESC`,
  );
  const meses = fechados.rows.map(({ mes }) => mes);
  const mes = meses.find((fechado) => fechado === mesPedido) ?? meses[0] ?? null;
  if (!mes) return { meses, mes, adesao: null, custo: null, linhas: [], total: { cupons: 0, economia: 0 } };

  const adesao = await banco.query<{ elegiveis: number; ativos: number | null; custo: string | null }>(
    "SELECT elegiveis, ativos, custo_centavos AS custo FROM adesao_mensal WHERE empresa_id = ctx_empresa() AND mes = $1",
    [`${mes}-01`],
  );
  // bigint chega como texto; em centavos, cabe com folga em um número.
  const { rows } = await banco.query<Omit<LinhaDoPainel, "economia"> & { economia: string }>(
    `SELECT categoria, pessoas, cupons_usados AS cupons, economia_centavos AS economia
       FROM relatorio_mensal WHERE empresa_id = ctx_empresa() AND mes = $1
      ORDER BY categoria = 'demais', economia_centavos DESC, categoria`,
    [`${mes}-01`],
  );
  const linhas = rows.map((linha) => ({ ...linha, economia: Number(linha.economia) }));
  const { custo = null, ...pessoas } = adesao.rows[0] ?? {};
  return {
    meses,
    mes,
    adesao: "elegiveis" in pessoas ? pessoas : null,
    custo: custo === null ? null : Number(custo),
    linhas,
    total: linhas.reduce(
      (soma, { cupons, economia }) => ({ cupons: soma.cupons + cupons, economia: soma.economia + economia }),
      { cupons: 0, economia: 0 },
    ),
  };
}

export function buscarPainel(contexto: ContextoRh, mesPedido?: string): Promise<Painel> {
  return comContexto(contexto, (banco) => lerPainel(banco, mesPedido));
}
