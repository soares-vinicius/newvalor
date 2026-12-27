import type { ContextoRh } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { semNulo } from "@/comum/texto";

export const PESSOAS_POR_LISTA = 50;

const CONDICOES = {
  todas: "true",
  com_acesso: "NOT p.desligada",
  email_a_confirmar: 'p."emailAConfirmar"',
  desligadas: "p.desligada",
};
export type Situacao = keyof typeof CONDICOES;
export type Filtro = { busca: string; situacao: Situacao; pagina: number };

/** Não diz se a pessoa já ativou a conta: o RH vê a adesão só em número agregado. */
export type Pessoa = { id: string; email: string; desligada: boolean; emailAConfirmar: boolean };
export type Lista = { filtro: Filtro; pessoas: Pessoa[]; total: number; paginas: number };

/** O filtro vem do navegador: valor desconhecido vira o padrão, e página depois do fim vira a última. */
export async function listarColaboradores(contexto: ContextoRh, pedido: Partial<Filtro> = {}): Promise<Lista> {
  const busca = semNulo(String(pedido.busca ?? "")).trim().toLowerCase();
  const situacao = Object.hasOwn(CONDICOES, pedido.situacao ?? "") ? pedido.situacao! : "todas";
  const DA_LISTA = `
    FROM (SELECT c.id, c.email, c.situacao = 'desligado' AS desligada, t.colaborador_id IS NOT NULL AS "emailAConfirmar"
            FROM colaborador c LEFT JOIN troca_de_email t ON t.colaborador_id = c.id AND t.empresa_id = c.empresa_id
           WHERE c.empresa_id = ctx_empresa() AND strpos(c.email, $1) > 0) p
   WHERE ${CONDICOES[situacao]}`;
  return comContexto(contexto, async (banco) => {
    const { rows } = await banco.query<{ total: number }>(`SELECT count(*)::int AS total ${DA_LISTA}`, [busca]);
    const { total } = rows[0]!;
    const paginas = Math.max(1, Math.ceil(total / PESSOAS_POR_LISTA));
    const pagina = Math.min(paginas, Math.max(1, Math.trunc(Number(pedido.pagina)) || 1));
    const { rows: pessoas } = await banco.query<Pessoa>(
      `SELECT p.* ${DA_LISTA} ORDER BY p.desligada, p.email, p.id LIMIT $2 OFFSET $3`,
      [busca, PESSOAS_POR_LISTA, (pagina - 1) * PESSOAS_POR_LISTA],
    );
    return { filtro: { busca, situacao, pagina }, pessoas, total, paginas };
  });
}
