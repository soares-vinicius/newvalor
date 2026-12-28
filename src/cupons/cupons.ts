import type { ContextoColaborador } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import type { FormaDeUso } from "@/ofertas/validar";
import type { Vantagem } from "@/ofertas/vantagem";

export type Cupom = {
  id: string;
  ofertaId: string;
  /** "codigo" é o código da própria marca, igual para todos, que o caixa da Nexo não valida. */
  forma: FormaDeUso;
  codigo: string;
  expiraEm: Date;
  titulo: string;
  marca: string;
  lojas: string[];
  /** Fora do ar porque lojas recusaram cupons. O cupom ainda vale, mas a pessoa precisa saber. */
  suspensa: boolean;
} & Vantagem;

const RECUSAS = ["oferta_indisponivel", "limite_por_pessoa", "oferta_esgotada", "colaborador_sem_acesso"] as const;
export type Recusa = (typeof RECUSAS)[number];
export type ResultadoDoCupom = { ok: true; cupomId: string } | { ok: false; motivo: Recusa };

/**
 * As regras ficam em gerar_cupom, no banco, numa transação só. Clique repetido devolve o mesmo cupom.
 */
export async function gerarCupom(contexto: ContextoColaborador, ofertaId: string): Promise<ResultadoDoCupom> {
  // Um endereço alterado não é um identificador; para a pessoa, é só uma promoção que não existe.
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(ofertaId)) return { ok: false, motivo: "oferta_indisponivel" };
  try {
    const { rows } = await comContexto(contexto, (banco) =>
      banco.query<{ id: string }>("SELECT id FROM gerar_cupom($1)", [ofertaId]),
    );
    return { ok: true, cupomId: rows[0]!.id };
  } catch (erro) {
    const motivo = RECUSAS.find((recusa) => recusa === (erro as Error).message);
    if (motivo) return { ok: false, motivo };
    throw erro;
  }
}

/** Só os que ainda dá para usar, do que vence antes para o que vence depois. */
export async function listarCupons(contexto: ContextoColaborador): Promise<Cupom[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<Cupom>(
      `SELECT id, oferta_id AS "ofertaId", forma, codigo, expira_em AS "expiraEm", titulo, marca,
              tipo, desconto, desconto_centavos AS "descontoCentavos", leve, pague, beneficio, lojas, suspensa FROM meus_cupons()`,
    ),
  );
  return rows;
}

/** Sem economia quando a vantagem não tem valor em reais, como um brinde. */
export type Uso = { id: string; usadoEm: Date; titulo: string; marca: string; loja: string; economia: number | null };

/** Só cupons usados, do mais recente para o mais antigo. O total é a soma exata do que aparece na lista. */
export async function listarUsos(contexto: ContextoColaborador): Promise<{ usos: Uso[]; total: number }> {
  const { rows: usos } = await comContexto(contexto, (banco) =>
    banco.query<Uso>(
      `SELECT id, usado_em AS "usadoEm", titulo, marca, loja, economia_centavos AS economia FROM meus_usos()`,
    ),
  );
  return { usos, total: usos.reduce((soma, { economia }) => soma + (economia ?? 0), 0) };
}

/** "A1B2C3D4E5F6" vira "A1B2-C3D4-E5F6", mais fácil de ditar no caixa. */
export function separarCodigo(codigo: string): string {
  return codigo.match(/.{1,4}/g)?.join("-") ?? codigo;
}
