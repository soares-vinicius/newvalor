import type { PoolClient } from "pg";
import type { ContextoAdmin, ContextoParceiro } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { semNulo } from "@/comum/texto";
import { emDemonstracao } from "@/config/demonstracao";
import { guardarImagem, imagemAceita, type MudancaDaImagem } from "./imagem";
import { colunasDaVantagem, type Vantagem } from "./vantagem";
import { validarOferta, type CamposDaOferta, type ErrosDaOferta, type FormaDeUso, type OfertaValida } from "./validar";

export type SituacaoDaOferta = "em_analise" | "devolvida" | "publicada" | "pausada" | "encerrada";
/** O que o Parceiro escreve em uma promoção. */
export type ConteudoDaOferta = {
  titulo: string;
  descricao: string;
  naoValePara: string;
  precoInicialCentavos: number | null;
  categoria: string;
  fim: Date;
  limiteTotal: number;
  limitePorPessoa: number;
  forma: FormaDeUso;
  codigoPromocional: string | null;
  imagemId: string | null;
  imagemDescricao: string;
  etiquetas: string[];
  publica: boolean;
  tituloBusca: string;
  descricaoBusca: string;
  lojas: string[];
} & Vantagem;
export type OfertaNaLista = ConteudoDaOferta & {
  id: string;
  vencida: boolean;
  situacao: SituacaoDaOferta;
  motivo: string | null;
  /** Fora do ar porque lojas recusaram cupons. Só volta quando a equipe confere. */
  suspensa: boolean;
};
/** Mudança pedida em uma promoção aprovada, que ainda não vale. */
export type EdicaoPendente = { situacao: "em_analise" | "devolvida"; motivo: string | null };
export type OfertaDoParceiro = OfertaNaLista & { edicao: EdicaoPendente | null };
export type ResultadoDoEnvio = { ok: true } | { ok: false; erros: ErrosDaOferta } | { ok: false; indisponivel: true };

/** Colunas de OfertaNaLista, para consultas em que a oferta se chama "o". */
export const COLUNAS_DA_LISTA = `
  o.id, o.titulo, o.descricao, o.nao_vale_para AS "naoValePara", o.preco_inicial_centavos AS "precoInicialCentavos", o.categoria, ${colunasDaVantagem("o")}, o.fim, o.fim <= now() AS vencida,
  o.limite_total AS "limiteTotal", o.limite_por_pessoa AS "limitePorPessoa",
  o.forma, o.codigo_promocional AS "codigoPromocional", o.imagem_id AS "imagemId", o.imagem_descricao AS "imagemDescricao",
  o.etiquetas, o.publica, o.titulo_busca AS "tituloBusca", o.descricao_busca AS "descricaoBusca",
  o.situacao, o.suspensa_em IS NOT NULL AS suspensa, o.motivo_devolucao AS motivo,
  ARRAY(SELECT l.nome || ', ' || l.cidade FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
         WHERE ol.oferta_id = o.id AND ol.removida_em IS NULL ORDER BY l.cidade, l.nome) AS lojas`;

/** A promoção vale até o último segundo do dia escolhido, em São Paulo. */
const FIM_DO_DIA = (parametro: string) =>
  `((${parametro}::date + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo') - interval '1 second'`;

/** Colunas que o Parceiro escreve e o valor de cada uma, na mesma ordem. */
const COLUNAS = [
  "titulo", "categoria", "tipo", "desconto_percent", "desconto_centavos", "leve", "pague", "beneficio", "cashback_percent", "fim", "limite_total", "limite_por_pessoa", "descricao", "nao_vale_para", "preco_inicial_centavos", "etiquetas",
  "forma", "codigo_promocional", "imagem_descricao", "publica", "titulo_busca", "descricao_busca", "imagem_id",
];
const PARAMETROS = COLUNAS.map((coluna, posicao) => (coluna === "fim" ? FIM_DO_DIA(`$${posicao + 1}`) : `$${posicao + 1}`));
const valores = (oferta: OfertaValida, imagemId: string | null) => [
  oferta.titulo,
  oferta.categoria,
  oferta.tipo,
  oferta.desconto,
  oferta.descontoCentavos,
  oferta.leve,
  oferta.pague,
  oferta.beneficio,
  oferta.cashback,
  oferta.validade,
  oferta.limiteTotal,
  oferta.limitePorPessoa,
  oferta.descricao,
  oferta.naoValePara,
  oferta.precoInicialCentavos,
  oferta.etiquetas,
  oferta.forma,
  oferta.codigoPromocional,
  imagemId ? oferta.imagemDescricao : "",
  oferta.publica,
  oferta.tituloBusca,
  oferta.descricaoBusca,
  imagemId,
];

export async function listarOfertas(contexto: ContextoParceiro): Promise<OfertaDoParceiro[]> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<OfertaDoParceiro>(
      `SELECT ${COLUNAS_DA_LISTA},
              CASE WHEN e.id IS NOT NULL THEN jsonb_build_object('situacao', e.situacao, 'motivo', e.motivo_devolucao) END AS edicao
         FROM oferta o LEFT JOIN oferta e ON e.edicao_de = o.id AND e.marca_id = ctx_marca()
        WHERE o.marca_id = ctx_marca() AND o.edicao_de IS NULL ORDER BY o.inicio DESC, o.titulo`,
    ),
  );
  return rows;
}

/** Cria a promoção e envia para a equipe. Ela só aparece depois de aprovada. */
export async function enviarOferta(
  contexto: ContextoParceiro,
  digitado: CamposDaOferta,
  lojas: string[],
  imagem: MudancaDaImagem = "manter",
): Promise<ResultadoDoEnvio> {
  const transacao: Transacao = (executar) => comContexto(contexto, executar);
  return conferirEGravar(transacao, digitado, lojas, imagem, async () => ({ imagemId: null, gravar: criar(null) }));
}

/** Grava uma linha nova; com edicaoDe, é uma mudança pedida em uma promoção que já existe. */
const criar = (edicaoDe: string | null) => async (banco: PoolClient, oferta: OfertaValida, imagemId: string | null) => {
  const { rows } = await banco.query<{ id: string }>(
    `INSERT INTO oferta (marca_id, inicio, edicao_de, ${COLUNAS.join(", ")})
     VALUES (ctx_marca(), now(), $${COLUNAS.length + 1}, ${PARAMETROS.join(", ")}) RETURNING id`,
    [...valores(oferta, imagemId), edicaoDe],
  );
  return rows[0]!.id;
};

const reescrever = (ofertaId: string) => async (banco: PoolClient, oferta: OfertaValida, imagemId: string | null) => {
  await banco.query(
    `UPDATE oferta SET ${COLUNAS.map((coluna, posicao) => `${coluna} = ${PARAMETROS[posicao]}`).join(", ")},
            situacao = 'em_analise', motivo_devolucao = NULL, envio = envio + 1
      WHERE marca_id = ctx_marca() AND id = $${COLUNAS.length + 1}`,
    [...valores(oferta, imagemId), ofertaId],
  );
  await banco.query("DELETE FROM oferta_loja WHERE marca_id = ctx_marca() AND oferta_id = $1", [ofertaId]);
  return ofertaId;
};

/** O Parceiro já vem preso à própria marca. A equipe passa a agir na marca da promoção, só nesta transação. */
function naMarcaDaOferta<T>(
  contexto: ContextoParceiro | ContextoAdmin,
  ofertaId: string,
  executar: (banco: PoolClient) => Promise<T>,
): Promise<T> {
  return comContexto(contexto, async (banco) => {
    if (contexto.papel === "admin") {
      await banco.query("SELECT set_config('app.marca_id', marca_id::text, true) FROM oferta WHERE id::text = $1", [
        semNulo(ofertaId),
      ]);
    }
    return executar(banco);
  });
}

/** Resumo do conteúdo de uma oferta. Muda a cada edição, mas não quando alguém gera um cupom ou avisa uma recusa. */
const VERSAO = "md5((to_jsonb(oferta) - '{emitidos,conferida_em,suspensa_em}'::text[])::text)";

/** O que a equipe está editando: a mudança pendente, se houver, ou a própria promoção. Null se não existe. */
export async function buscarVersao(contexto: ContextoAdmin, ofertaId: string): Promise<string | null> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ versao: string }>(
      `SELECT ${VERSAO} AS versao FROM oferta WHERE id::text = $1 OR edicao_de::text = $1 ORDER BY edicao_de NULLS LAST LIMIT 1`,
      [semNulo(ofertaId)],
    ),
  );
  return rows[0]?.versao ?? null;
}

/**
 * Muda uma promoção em qualquer situação, menos encerrada. A que a equipe ainda não aprovou muda na hora e volta para a fila.
 * A já aprovada continua no ar como está, e a mudança espera a equipe em outra linha.
 * Quando é a própria equipe que edita, a mudança na já aprovada vale na hora, e "versao" é a que a pessoa leu:
 * se outra pessoa mudou algo nesse meio-tempo, nada é gravado.
 */
export async function editarOferta(
  contexto: ContextoParceiro | ContextoAdmin,
  ofertaId: string,
  digitado: CamposDaOferta,
  lojas: string[],
  imagem: MudancaDaImagem = "manter",
  versao?: string,
): Promise<ResultadoDoEnvio> {
  const daEquipe = contexto.papel === "admin";
  const naMarca: Transacao = (executar) => naMarcaDaOferta(contexto, ofertaId, executar);
  return conferirEGravar(naMarca, digitado, lojas, imagem, async (banco) => {
    type Linha = { id: string; versao: string; situacao: SituacaoDaOferta; forma: FormaDeUso; emitidos: number; imagemId: string | null };
    const buscar = async (condicao: string) =>
      (
        await banco.query<Linha>(
          `SELECT id, ${VERSAO} AS versao, situacao, forma, emitidos, imagem_id AS "imagemId" FROM oferta
            WHERE marca_id = ctx_marca() AND ${condicao} FOR UPDATE`,
          [semNulo(ofertaId)],
        )
      ).rows[0];
    const atual = await buscar("id::text = $1 AND edicao_de IS NULL");
    if (!atual || atual.situacao === "encerrada") return null;
    if (atual.situacao === "em_analise" || atual.situacao === "devolvida") {
      if (daEquipe && atual.versao !== versao) return null;
      return { imagemId: atual.imagemId, gravar: reescrever(atual.id), concluir: daEquipe ? registrarEdicao : undefined };
    }
    const pendente = await buscar("edicao_de::text = $1");
    if (daEquipe && (pendente ?? atual).versao !== versao) return null;
    return {
      imagemId: (pendente ?? atual).imagemId,
      noAr: atual,
      gravar: pendente ? reescrever(pendente.id) : criar(atual.id),
      concluir: daEquipe ? aplicarNaHora : undefined,
    };
  });
}

async function registrarEdicao(banco: PoolClient, ofertaId: string): Promise<void> {
  await banco.query("INSERT INTO registro_auditoria (ator, acao, alvo_id) VALUES (ctx_ator(), 'oferta.alterada', $1)", [ofertaId]);
}

async function aplicarNaHora(banco: PoolClient, edicaoId: string): Promise<void> {
  const { rows } = await banco.query<{ ok: boolean }>("SELECT aplicar_edicao(id, envio) AS ok FROM oferta WHERE id = $1", [edicaoId]);
  if (!rows[0]?.ok) throw new Error("A mudança da equipe não foi aplicada.");
}

type Transacao = <T>(executar: (banco: PoolClient) => Promise<T>) => Promise<T>;

type Destino = {
  /** A imagem de agora, para quando a pessoa não escolheu outra. */
  imagemId: string | null;
  /** Só em uma mudança de promoção já aprovada. */
  noAr?: { forma: FormaDeUso; emitidos: number };
  gravar: (banco: PoolClient, oferta: OfertaValida, imagemId: string | null) => Promise<string>;
  /** Roda por último, com as lojas já gravadas. */
  concluir?: (banco: PoolClient, ofertaId: string) => Promise<void>;
};

async function conferirEGravar(
  transacao: Transacao,
  digitado: CamposDaOferta,
  lojas: string[],
  imagem: MudancaDaImagem,
  escolherDestino: (banco: PoolClient) => Promise<Destino | null>,
): Promise<ResultadoDoEnvio> {
  const conferida = validarOferta(digitado);
  const escolhidas = [...new Set(lojas.map(semNulo))];
  return transacao(async (banco) => {
    const { rows } = await banco.query<{ id: string }>(
      "SELECT id FROM loja WHERE marca_id = ctx_marca() AND id::text = ANY($1)",
      [escolhidas],
    );
    const lojasValidas = rows.length > 0 && rows.length === escolhidas.length;
    const erros: ErrosDaOferta = {
      ...(!conferida.ok && conferida.erros),
      ...(!lojasValidas && { lojas: "invalido" }),
      ...(!imagemAceita(imagem) && { imagem: "invalido" }),
    };
    if (!conferida.ok || Object.keys(erros).length > 0) return { ok: false, erros };

    const destino = await escolherDestino(banco);
    if (!destino) return { ok: false, indisponivel: true };
    const { oferta } = conferida;
    // Prometer dinheiro a pessoas reais depende de regras que ainda não existem.
    if (oferta.tipo === "cashback" && !emDemonstracao()) return { ok: false, erros: { tipo: "invalido" } };
    if (destino.noAr && destino.noAr.forma !== oferta.forma) return { ok: false, erros: { forma: "invalido" } };
    if (destino.noAr && destino.noAr.emitidos > oferta.limiteTotal) {
      return { ok: false, erros: { limiteTotal: "abaixo_dos_gerados" } };
    }
    const imagemId =
      imagem === "manter" ? destino.imagemId : imagem === "apagar" ? null : await guardarImagem(banco, imagem);
    const ofertaId = await destino.gravar(banco, oferta, imagemId);
    await banco.query(
      "INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) SELECT $1, unnest($2::uuid[]), ctx_marca()",
      [ofertaId, rows.map(({ id }) => id)],
    );
    await destino.concluir?.(banco, ofertaId);
    return { ok: true };
  });
}

export type OfertaParaEditar = {
  campos: CamposDaOferta;
  lojas: string[];
  imagemId: string | null;
  /** O que a equipe pediu, se devolveu. */
  motivo: string | null;
  /** Já foi aprovada: a versão atual continua valendo até a equipe aprovar a mudança. */
  aprovada: boolean;
  /** Já existe uma mudança esperando, e é ela que aparece no formulário. */
  pendente: boolean;
};

/** Null se foi encerrada ou, para o Parceiro, se não é da marca dele. */
export async function buscarParaEditar(
  contexto: ContextoParceiro | ContextoAdmin,
  ofertaId: string,
): Promise<OfertaParaEditar | null> {
  const { rows } = await naMarcaDaOferta(contexto, ofertaId, (banco) =>
    banco.query<CamposDaOferta & Omit<OfertaParaEditar, "campos">>(
      `SELECT v.titulo, v.descricao, v.nao_vale_para AS "naoValePara", v.categoria, v.tipo,
              coalesce(v.desconto_percent::text, '') AS desconto,
              coalesce(replace((v.desconto_centavos / 100.0)::numeric(12, 2)::text, '.', ','), '') AS "descontoEmReais",
              coalesce(replace((v.preco_inicial_centavos / 100.0)::numeric(12, 2)::text, '.', ','), '') AS "precoInicial",
              coalesce(v.leve::text, '') AS leve, coalesce(v.pague::text, '') AS pague, coalesce(v.beneficio, '') AS beneficio,
              coalesce(v.cashback_percent::text, '') AS cashback,
              to_char(v.fim AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD') AS validade,
              v.forma, coalesce(v.codigo_promocional, '') AS "codigoPromocional",
              v.limite_total::text AS "limiteTotal", v.limite_por_pessoa::text AS "limitePorPessoa",
              v.imagem_descricao AS "imagemDescricao", array_to_string(v.etiquetas, ', ') AS etiquetas,
              CASE WHEN v.publica THEN 'sim' ELSE '' END AS publica,
              v.titulo_busca AS "tituloBusca", v.descricao_busca AS "descricaoBusca",
              v.imagem_id AS "imagemId", v.motivo_devolucao AS motivo,
              o.situacao IN ('publicada', 'pausada') AS aprovada, v.id <> o.id AS pendente,
              ARRAY(SELECT loja_id::text FROM oferta_loja WHERE oferta_id = v.id AND removida_em IS NULL) AS lojas
         FROM oferta o JOIN oferta v ON v.id = coalesce((SELECT e.id FROM oferta e WHERE e.edicao_de = o.id), o.id)
        WHERE o.marca_id = ctx_marca() AND o.id::text = $1 AND o.edicao_de IS NULL AND o.situacao <> 'encerrada'`,
      [semNulo(ofertaId)],
    ),
  );
  if (!rows[0]) return null;
  const { lojas, imagemId, motivo, aprovada, pendente, ...campos } = rows[0];
  return { campos, lojas, imagemId, motivo, aprovada, pendente };
}

/** Desiste da mudança que espera a equipe. A promoção do ar não muda. False se não havia mudança. */
export async function descartarEdicao(contexto: ContextoParceiro, ofertaId: string): Promise<boolean> {
  return comContexto(contexto, async (banco) => {
    const { rows } = await banco.query<{ id: string }>(
      "SELECT id FROM oferta WHERE marca_id = ctx_marca() AND edicao_de::text = $1 FOR UPDATE",
      [semNulo(ofertaId)],
    );
    if (!rows[0]) return false;
    await banco.query("DELETE FROM oferta_loja WHERE marca_id = ctx_marca() AND oferta_id = $1", [rows[0].id]);
    await banco.query("DELETE FROM oferta WHERE marca_id = ctx_marca() AND id = $1", [rows[0].id]);
    return true;
  });
}

/** Pausar esconde na hora e impede cupom novo; o que já foi gerado continua valendo. False se não mudou nada. */
export async function pausarOferta(contexto: ContextoParceiro, ofertaId: string): Promise<boolean> {
  return trocarSituacao(contexto, ofertaId, "publicada", "pausada");
}

export async function retomarOferta(contexto: ContextoParceiro, ofertaId: string): Promise<boolean> {
  return trocarSituacao(contexto, ofertaId, "pausada", "publicada");
}

async function trocarSituacao(contexto: ContextoParceiro, ofertaId: string, de: SituacaoDaOferta, para: SituacaoDaOferta) {
  const { rowCount } = await comContexto(contexto, (banco) =>
    banco.query(
      `UPDATE oferta SET situacao = $3
        WHERE marca_id = ctx_marca() AND id::text = $1 AND situacao = $2 AND fim > now()`,
      [ofertaId, de, para],
    ),
  );
  return rowCount === 1;
}
