import type { ContextoAdmin, ContextoColaborador } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarNome } from "@/comum/nome";
import { semNulo } from "@/comum/texto";
import { localizarCidades, semAcento } from "@/ofertas/lugares";

export type DadosDoPedido = { nome: string; cidade: string };
/** "noClube": a marca já tem loja nesta cidade. */
export type PedidoDaPessoa = DadosDoPedido & { id: string; noClube: boolean };
export type LojaPedida = DadosDoPedido & { pessoas: number; ultimoEm: Date };
export type ResultadoDoPedido =
  | { ok: true; situacao: "novo" | "repetido" | "no_clube" }
  | { ok: false; erros: Partial<Record<keyof DadosDoPedido, "invalido">> }
  | { ok: false; limite: true };

/** Evita que uma pessoa encha a lista da equipe. Retirar um pedido abre lugar para outro. */
export const PEDIDOS_POR_PESSOA = 20;

const DA_PESSOA = "p.colaborador_id = ctx_colaborador() AND p.empresa_id = ctx_empresa()";
const NO_CLUBE = `EXISTS (SELECT 1 FROM loja l JOIN marca m ON m.id = l.marca_id
  WHERE m.situacao = 'ativa' AND chave_do_nome(m.nome) = p.chave_nome AND chave_do_nome(l.cidade) = p.chave_cidade)`;

export async function pedirLoja(contexto: ContextoColaborador, dados: DadosDoPedido): Promise<ResultadoDoPedido> {
  const nome = normalizarNome(semNulo(dados.nome));
  const cidade = normalizarNome(semNulo(dados.cidade));
  const erros = {
    ...((!nome || !semAcento(nome) || nome.replace(/\D/g, "").length >= 8) && { nome: "invalido" as const }),
    ...((!cidade || localizarCidades([cidade]).length === 0) && { cidade: "invalido" as const }),
  };
  if (Object.keys(erros).length > 0) return { ok: false, erros };

  return comContexto(contexto, async (banco) => {
    const { rows: antes } = await banco.query<{ total: number }>(`SELECT count(*)::int AS total FROM pedido_de_loja p WHERE ${DA_PESSOA}`);
    if (antes[0]!.total >= PEDIDOS_POR_PESSOA) return { ok: false, limite: true };
    const { rowCount } = await banco.query(
      `INSERT INTO pedido_de_loja (colaborador_id, empresa_id, nome, cidade)
       VALUES (ctx_colaborador(), ctx_empresa(), $1, $2) ON CONFLICT DO NOTHING`,
      [nome, cidade],
    );
    if (rowCount === 0) return { ok: true, situacao: "repetido" };
    const { rows } = await banco.query<{ noClube: boolean }>(
      `SELECT ${NO_CLUBE} AS "noClube" FROM pedido_de_loja p
        WHERE ${DA_PESSOA} AND p.chave_nome = chave_do_nome($1) AND p.chave_cidade = chave_do_nome($2)`,
      [nome, cidade],
    );
    return { ok: true, situacao: rows[0]?.noClube ? "no_clube" : "novo" };
  });
}

export async function listarPedidos(contexto: ContextoColaborador): Promise<PedidoDaPessoa[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<PedidoDaPessoa>(
      `SELECT p.id, p.nome, p.cidade, ${NO_CLUBE} AS "noClube" FROM pedido_de_loja p WHERE ${DA_PESSOA} ORDER BY p.criado_em DESC, p.id`,
    ),
  );
  return rows;
}

export async function retirarPedido(contexto: ContextoColaborador, pedidoId: string): Promise<void> {
  await comContexto(contexto, (banco) =>
    banco.query(`DELETE FROM pedido_de_loja p WHERE ${DA_PESSOA} AND p.id::text = $1`, [semNulo(pedidoId)]),
  );
}

/** A lista de vendas da equipe: as mais pedidas primeiro, sem dizer quem pediu. A que já está no clube sai sozinha. */
export async function listarMaisPedidas(contexto: ContextoAdmin): Promise<LojaPedida[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<LojaPedida>(
      `SELECT mode() WITHIN GROUP (ORDER BY p.nome) AS nome, mode() WITHIN GROUP (ORDER BY p.cidade) AS cidade,
              count(*)::int AS pessoas, max(p.criado_em) AS "ultimoEm"
         FROM pedido_de_loja p WHERE NOT ${NO_CLUBE}
        GROUP BY p.chave_nome, p.chave_cidade ORDER BY pessoas DESC, "ultimoEm" DESC, nome LIMIT 200`,
    ),
  );
  return rows;
}
