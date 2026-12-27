import type { ContextoColaborador } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { COLUNAS, VALIDAS, type OfertaNoCatalogo } from "@/ofertas/buscar";

/** "Loja" é como a pessoa chama a marca. */
export type LojaFavorita = { id: string; nome: string; avisa: boolean; promocoes: number };
export type Favoritos = {
  /** Entraram no ar depois que a pessoa ligou o aviso ou marcou as anteriores como vistas. */
  novas: OfertaNoCatalogo[];
  lojas: LojaFavorita[];
  ofertas: OfertaNoCatalogo[];
  /** Hora da consulta. Só o que entrou no ar até aqui pode ser marcado como visto. */
  lidoEm: Date;
};

const DA_PESSOA = "f.colaborador_id = ctx_colaborador() AND f.empresa_id = ctx_empresa()";

/** Promoção aprovada antes da data de início só vira novidade quando começa. */
const NO_AR_DESDE = "greatest(o.inicio, o.publicada_em)";
const E_NOVA = `EXISTS (SELECT 1 FROM favorito_marca f
  WHERE ${DA_PESSOA} AND f.marca_id = o.marca_id AND ${NO_AR_DESDE} > f.avisar_desde)`;

export async function listarFavoritos(contexto: ContextoColaborador): Promise<Favoritos> {
  return comContexto(contexto, async (banco) => {
    const { rows: hora } = await banco.query<{ agora: Date }>("SELECT now() AS agora");
    const { rows: novas } = await banco.query<OfertaNoCatalogo>(
      `SELECT ${COLUNAS} ${VALIDAS} AND ${E_NOVA} ORDER BY ${NO_AR_DESDE} DESC, o.id`,
    );
    const { rows: lojas } = await banco.query<LojaFavorita>(
      `SELECT f.marca_id AS id, marca.nome, f.avisar_desde IS NOT NULL AS avisa,
              (SELECT count(*)::int ${VALIDAS} AND o.marca_id = f.marca_id) AS promocoes
         FROM favorito_marca f JOIN marca ON marca.id = f.marca_id WHERE ${DA_PESSOA} ORDER BY lower(marca.nome)`,
    );
    const { rows: ofertas } = await banco.query<OfertaNoCatalogo>(
      `SELECT ${COLUNAS} ${VALIDAS}
          AND EXISTS (SELECT 1 FROM favorito_oferta f WHERE ${DA_PESSOA} AND f.oferta_id = o.id) ORDER BY o.fim, o.id`,
    );
    return { novas, lojas, ofertas, lidoEm: hora[0]!.agora };
  });
}

export async function contarNovas(contexto: ContextoColaborador): Promise<number> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ total: number }>(`SELECT count(*)::int AS total ${VALIDAS} AND ${E_NOVA}`),
  );
  return rows[0]!.total;
}

/** Null se a pessoa não marcou a loja. */
export async function buscarLojaFavorita(contexto: ContextoColaborador, marcaId: string): Promise<{ avisa: boolean } | null> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ avisa: boolean }>(
      `SELECT f.avisar_desde IS NOT NULL AS avisa FROM favorito_marca f WHERE ${DA_PESSOA} AND f.marca_id::text = $1`,
      [marcaId],
    ),
  );
  return rows[0] ?? null;
}

// As funções abaixo recebem o estado final, e não "inverter": clique repetido dá no mesmo.
// Identificador que não existe, ou que a pessoa não pode ver, não muda nada.

export async function favoritarOferta(contexto: ContextoColaborador, ofertaId: string, marcar: boolean): Promise<void> {
  await comContexto(contexto, (banco) =>
    banco.query(
      marcar
        ? `INSERT INTO favorito_oferta (colaborador_id, empresa_id, oferta_id)
           SELECT ctx_colaborador(), ctx_empresa(), o.id ${VALIDAS} AND o.id::text = $1 ON CONFLICT DO NOTHING`
        : `DELETE FROM favorito_oferta f WHERE ${DA_PESSOA} AND f.oferta_id::text = $1`,
      [ofertaId],
    ),
  );
}

export async function favoritarLoja(contexto: ContextoColaborador, marcaId: string, marcar: boolean): Promise<void> {
  await comContexto(contexto, (banco) =>
    banco.query(
      marcar
        ? `INSERT INTO favorito_marca (colaborador_id, empresa_id, marca_id)
           SELECT ctx_colaborador(), ctx_empresa(), id FROM marca WHERE situacao = 'ativa' AND id::text = $1
           ON CONFLICT DO NOTHING`
        : `DELETE FROM favorito_marca f WHERE ${DA_PESSOA} AND f.marca_id::text = $1`,
      [marcaId],
    ),
  );
}

/** Os avisos contam a partir de agora: o que já estava no ar não é novidade. */
export async function avisarDaLoja(contexto: ContextoColaborador, marcaId: string, avisar: boolean): Promise<void> {
  await comContexto(contexto, (banco) =>
    banco.query(
      `UPDATE favorito_marca f SET avisar_desde = CASE WHEN $2 THEN coalesce(f.avisar_desde, now()) END
        WHERE ${DA_PESSOA} AND f.marca_id::text = $1`,
      [marcaId, avisar],
    ),
  );
}

/** A promoção que entrou no ar depois que a página abriu continua como novidade. */
export async function marcarVistas(contexto: ContextoColaborador, lidoEm: Date): Promise<void> {
  if (Number.isNaN(lidoEm.getTime())) return;
  await comContexto(contexto, (banco) =>
    banco.query(
      `UPDATE favorito_marca f SET avisar_desde = greatest(f.avisar_desde, least($1::timestamptz, now()))
        WHERE ${DA_PESSOA} AND f.avisar_desde IS NOT NULL`,
      [lidoEm],
    ),
  );
}
