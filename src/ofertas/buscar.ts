import type { PoolClient } from "pg";
import { VISITANTE, type ContextoDeEmpresa } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { semNulo } from "@/comum/texto";
import { CATEGORIAS } from "./categorias";
import type { CidadeNoMapa } from "./mapa";
import { ORDENS, type Ordem } from "./ordens";
import type { FormaDeUso } from "./validar";
import { colunasDaVantagem, textoDaVantagem, type Vantagem } from "./vantagem";

export type Filtro = {
  /** Palavras do nome, da descrição ou das etiquetas da promoção, da loja ou da categoria. */
  busca?: string;
  /** Nome da marca, que na tela da pessoa se chama loja. */
  marca?: string;
  categoria?: string;
  cidade?: string;
  /** Cidades próximas da pessoa, da mais próxima para a mais distante. Com "cidade", é ignorado. */
  perto?: string[];
  /** Quanto a pessoa quer pagar, no máximo. Só passa a promoção que informa o preço inicial. */
  precoMaximo?: number;
  /** Sem ordem: as mais próximas quando há "perto"; se não, as mais novas. */
  ordem?: Ordem;
};
export type OfertaNoCatalogo = {
  id: string;
  titulo: string;
  marca: string;
  categoria: string;
  fim: Date;
  imagemId: string | null;
  cidades: string[];
  /** Marcada pela pessoa. Para o RH, sempre falso. */
  favorita: boolean;
  /** "ativada": há um cupom para usar. "resgatada": pegou o código da marca. "usada": chegou ao limite. Para o RH, sempre null. */
  situacao: "ativada" | "resgatada" | "usada" | null;
  /** Última conferência com a loja ou último cupom aceito. Null: ainda não aconteceu. */
  conferidaEm: Date | null;
  /** O menor valor que a pessoa paga, já com a vantagem. Null: a marca não informou. */
  precoInicialCentavos: number | null;
} & Vantagem;
export type Alternativa = Filtro & { total: number };
export type Catalogo = {
  /** O filtro usado de fato: categoria que não existe é ignorada. */
  filtro: Filtro;
  ofertas: OfertaNoCatalogo[];
  total: number;
  /** Cidades e marcas com alguma promoção válida, para montar o filtro. */
  cidades: string[];
  marcas: string[];
  /** Só quando nada foi encontrado: buscas parecidas que têm resultado. */
  alternativas: Alternativa[];
};

/**
 * Só a promoção que ainda dá para usar. Marca ativa e aprovação já vêm da regra do banco,
 * e a situação se repete aqui para a consulta não depender só dela.
 */
export const VALIDAS = `
  FROM oferta o JOIN marca m ON m.id = o.marca_id
 WHERE o.situacao = 'publicada' AND o.suspensa_em IS NULL AND now() BETWEEN o.inicio AND o.fim AND o.emitidos < o.limite_total`;

/** As colunas de OfertaNoCatalogo. */
export const COLUNAS = `o.id, o.titulo, m.nome AS marca, o.categoria, ${colunasDaVantagem("o")}, o.fim, o.imagem_id AS "imagemId",
  o.preco_inicial_centavos AS "precoInicialCentavos",
  ARRAY(SELECT min(l.cidade) FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
         WHERE ol.oferta_id = o.id GROUP BY lower(l.cidade) ORDER BY 1) AS cidades,
  EXISTS (SELECT 1 FROM favorito_oferta f WHERE f.oferta_id = o.id AND f.colaborador_id = ctx_colaborador()) AS favorita,
  -- O código da marca vale enquanto a promoção durar, por isso o prazo gravado nele não conta.
  (SELECT CASE WHEN o.forma = 'codigo' THEN CASE WHEN bool_or(c.situacao = 'gerado') THEN 'resgatada' END
               WHEN bool_or(c.situacao = 'gerado' AND c.expira_em > now()) THEN 'ativada'
               WHEN count(*) FILTER (WHERE c.situacao = 'usado') >= o.limite_por_pessoa THEN 'usada' END
     FROM cupom c WHERE c.oferta_id = o.id AND c.colaborador_id = ctx_colaborador()) AS situacao,
  ultima_conferencia(o.id) AS "conferidaEm"`;

/** "Almoço" e "almoco" são a mesma busca. O mesmo que semAcento faz com o que a pessoa digitou. */
const semAcentoNoBanco = (texto: string) =>
  `translate(lower(${texto}), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn')`;
const semAcento = (texto: string) => texto.toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");

const COM_FILTRO = `${VALIDAS}
   AND ($1::text IS NULL OR o.categoria = $1)
   AND ($2::text[] IS NULL OR EXISTS (
         SELECT 1 FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
          WHERE ol.oferta_id = o.id AND lower(l.cidade) IN (SELECT lower(c) FROM unnest($2::text[]) c)))
   AND ($3::text IS NULL OR lower(m.nome) = lower($3))
   AND ($5::int IS NULL OR o.preco_inicial_centavos <= $5)
   AND NOT EXISTS (
         SELECT 1 FROM unnest($4::text[]) palavra
          WHERE strpos(${semAcentoNoBanco(`concat_ws(' ', o.titulo, m.nome, o.categoria, ${textoDaVantagem("o")}, o.descricao, array_to_string(o.etiquetas, ' '))`)}, palavra) = 0)`;

/** Posição da cidade pedida mais próxima. Percorre as lojas de cada promoção: use só quando houver "perto". */
const MAIS_PERTO = `(
  SELECT min(p.posicao) FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
    JOIN unnest($2::text[]) WITH ORDINALITY p (cidade, posicao) ON lower(p.cidade) = lower(l.cidade)
   WHERE ol.oferta_id = o.id)`;

// Só porcentagens se comparam entre si. Os descontos em reais vêm depois, e por último os tipos sem número.
const MAIOR_DESCONTO = "o.desconto_percent DESC NULLS LAST, o.desconto_centavos DESC NULLS LAST, o.inicio DESC";
const ORDENACAO: Record<Ordem, string> = {
  novas: "o.inicio DESC",
  antigas: "o.inicio",
  "maior-desconto": MAIOR_DESCONTO,
  "menor-desconto": "o.desconto_percent NULLS LAST, o.desconto_centavos NULLS LAST, o.inicio DESC",
  "menor-preco": `o.preco_inicial_centavos NULLS LAST, ${MAIOR_DESCONTO}`,
  "a-z": semAcentoNoBanco("o.titulo"),
  "z-a": `${semAcentoNoBanco("o.titulo")} DESC`,
};

/** Mais do que isso, só em pedido montado à mão. */
const MAXIMO_DE_CIDADES = 100;
export const TAMANHO_DA_BUSCA = 80;

export async function buscarOfertas(
  contexto: ContextoDeEmpresa,
  pedido: Omit<Filtro, "ordem"> & { ordem?: string },
  { limite = 20, deslocamento = 0 } = {},
): Promise<Catalogo> {
  const categoria = CATEGORIAS.find(({ valor }) => valor === pedido.categoria)?.valor;
  const cidade = semNulo(pedido.cidade ?? "").trim() || undefined;
  const perto = cidade ? [] : limparCidades(pedido.perto ?? []);
  const busca = semNulo(pedido.busca ?? "").trim().slice(0, TAMANHO_DA_BUSCA) || undefined;
  const marca = semNulo(pedido.marca ?? "").trim() || undefined;
  const precoMaximo = precoValido(pedido.precoMaximo);
  const ordem = ORDENS.find(({ valor }) => valor === pedido.ordem)?.valor;
  const filtro: Filtro = {
    ...(busca && { busca }),
    ...(marca && { marca }),
    ...(categoria && { categoria }),
    ...(cidade && { cidade }),
    ...(perto.length > 0 && { perto }),
    ...(precoMaximo && { precoMaximo }),
    ...(ordem && { ordem }),
  };

  const ordenacao = ordem ? ORDENACAO[ordem] : perto.length > 0 ? `${MAIS_PERTO}, ${ORDENACAO.novas}` : ORDENACAO.novas;

  return comContexto(contexto, async (banco) => {
    const total = await contar(banco, filtro);
    const { rows: ofertas } = await banco.query<OfertaNoCatalogo>(
      // Escolhe a página antes de montar os cartões: assim o banco não monta os das páginas puladas.
      `SELECT ${COLUNAS}
         FROM (SELECT o.id, row_number() OVER (ORDER BY ${ordenacao}, o.id) AS posicao ${COM_FILTRO}
                ORDER BY posicao LIMIT $6 OFFSET $7) pagina
         JOIN oferta o ON o.id = pagina.id JOIN marca m ON m.id = o.marca_id ORDER BY pagina.posicao`,
      [...parametros(filtro), limite, deslocamento],
    );
    const { rows: cidades } = await banco.query<{ cidade: string }>(
      `SELECT min(l.cidade) AS cidade FROM loja l JOIN oferta_loja ol ON ol.loja_id = l.id
        WHERE ol.oferta_id IN (SELECT o.id ${VALIDAS}) GROUP BY lower(l.cidade) ORDER BY 1`,
    );
    const { rows: marcas } = await banco.query<{ nome: string }>(
      `SELECT nome FROM marca WHERE id IN (SELECT o.marca_id ${VALIDAS}) ORDER BY ${semAcentoNoBanco("nome")}`,
    );
    return {
      filtro,
      ofertas: ofertas.map((oferta) => ({ ...oferta, cidades: proximasPrimeiro(oferta.cidades, perto) })),
      total,
      cidades: cidades.map((linha) => linha.cidade),
      marcas: marcas.map(({ nome }) => nome),
      alternativas: total === 0 ? await sugerir(banco, filtro) : [],
    };
  });
}

/** Quantas promoções aparecem ao tocar em uma cidade do mapa. O resto fica na lista. */
const OFERTAS_POR_CIDADE = 3;

/** As promoções do filtro em cada cidade de "perto", na ordem dela. Cidade sem promoção não vem. */
export async function buscarNoMapa(contexto: ContextoDeEmpresa, filtro: Filtro): Promise<CidadeNoMapa[]> {
  if (!filtro.perto || filtro.cidade) return [];
  return comContexto(contexto, async (banco) => {
    const { rows } = await banco.query<CidadeNoMapa>(
      `WITH valida AS (
         SELECT o.id, o.titulo, m.nome AS marca, ${colunasDaVantagem("o")},
                row_number() OVER (ORDER BY ${MAIOR_DESCONTO}, o.id)::int AS numero ${COM_FILTRO}
       ), na_cidade AS (
         SELECT min(l.cidade) AS cidade, min(p.posicao) AS posicao, v.numero, to_jsonb(v) - 'numero' AS oferta
           FROM valida v JOIN oferta_loja ol ON ol.oferta_id = v.id JOIN loja l ON l.id = ol.loja_id
           JOIN unnest($2::text[]) WITH ORDINALITY p (nome, posicao) ON lower(p.nome) = lower(l.cidade)
          GROUP BY lower(l.cidade), v.numero, to_jsonb(v)
       )
       SELECT min(cidade) AS cidade, array_agg(numero ORDER BY numero) AS numeros,
              to_json((array_agg(oferta ORDER BY numero))[1:${OFERTAS_POR_CIDADE}]) AS ofertas
         FROM na_cidade GROUP BY lower(cidade) ORDER BY min(posicao)`,
      parametros(filtro),
    );
    return rows;
  });
}

export type LojaDaOferta = { id: string; nome: string; cidade: string };
export type CondicoesDaOferta = Omit<OfertaNoCatalogo, "cidades"> & {
  marcaId: string;
  descricao: string;
  naoValePara: string;
  imagemDescricao: string;
  etiquetas: string[];
  forma: FormaDeUso;
  limitePorPessoa: number;
  lojas: LojaDaOferta[];
};

/** O que a pessoa precisa saber antes de gerar o cupom. Null se a promoção não existe ou não dá mais para usar. */
export async function buscarCondicoes(contexto: ContextoDeEmpresa, ofertaId: string): Promise<CondicoesDaOferta | null> {
  return comContexto(contexto, async (banco) => {
    const { rows } = await banco.query<Omit<CondicoesDaOferta, "lojas">>(
      `SELECT ${COLUNAS}, o.marca_id AS "marcaId", o.limite_por_pessoa AS "limitePorPessoa",
              o.descricao, o.nao_vale_para AS "naoValePara", o.imagem_descricao AS "imagemDescricao", o.etiquetas, o.forma
       ${VALIDAS} AND o.id::text = $1`,
      [semNulo(ofertaId)],
    );
    if (!rows[0]) return null;
    const { rows: lojas } = await banco.query<LojaDaOferta>(
      `SELECT l.id, l.nome, l.cidade FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
        WHERE ol.oferta_id = $1 ORDER BY lower(l.cidade), lower(l.nome)`,
      [rows[0].id],
    );
    return { ...rows[0], lojas };
  });
}

function limparCidades(cidades: string[]): string[] {
  return cidades
    .map((cidade) => semNulo(cidade).trim())
    .filter(Boolean)
    .slice(0, MAXIMO_DE_CIDADES);
}

/** O cartão mostra só as primeiras cidades: as próximas da pessoa vêm antes. */
function proximasPrimeiro(cidades: string[], perto: string[]): string[] {
  const ordem = perto.map((cidade) => cidade.toLowerCase());
  const proximas = cidades.filter((cidade) => ordem.includes(cidade.toLowerCase()));
  proximas.sort((a, b) => ordem.indexOf(a.toLowerCase()) - ordem.indexOf(b.toLowerCase()));
  return [...proximas, ...cidades.filter((cidade) => !proximas.includes(cidade))];
}

/** Zero, negativo ou maior que a coluna do banco só aparece em endereço montado à mão. */
const precoValido = (centavos?: number) =>
  centavos && Number.isInteger(centavos) && centavos > 0 && centavos <= 2_147_483_647 ? centavos : undefined;

/** Os valores de $1 a $5 em COM_FILTRO. */
function parametros({ busca, marca, categoria, cidade, perto, precoMaximo }: Filtro) {
  const palavras = semAcento(busca ?? "").split(/\s+/).filter(Boolean);
  return [categoria ?? null, cidade ? [cidade] : (perto ?? null), marca ?? null, palavras, precoMaximo ?? null];
}

export type OfertaPublica = Omit<OfertaNoCatalogo, "favorita" | "situacao" | "conferidaEm"> & {
  descricao: string;
  naoValePara: string;
  imagemDescricao: string;
  etiquetas: string[];
  tituloBusca: string;
  descricaoBusca: string;
};

/** Para quem não entrou. O código promocional nunca sai daqui. Null se não é pública ou não dá mais para usar. */
export async function buscarPublica(ofertaId: string): Promise<OfertaPublica | null> {
  const { rows } = await comContexto(VISITANTE, (banco) =>
    banco.query<OfertaPublica>(
      `SELECT o.id, o.titulo, m.nome AS marca, o.categoria, ${colunasDaVantagem("o")}, o.fim, o.descricao,
              o.nao_vale_para AS "naoValePara", o.preco_inicial_centavos AS "precoInicialCentavos",
              o.imagem_id AS "imagemId", o.imagem_descricao AS "imagemDescricao", o.etiquetas,
              o.titulo_busca AS "tituloBusca", o.descricao_busca AS "descricaoBusca",
              ARRAY(SELECT min(l.cidade) FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
                     WHERE ol.oferta_id = o.id GROUP BY lower(l.cidade) ORDER BY 1) AS cidades
       ${VALIDAS} AND o.publica AND o.id::text = $1`,
      [semNulo(ofertaId)],
    ),
  );
  return rows[0] ?? null;
}

/** Para o mapa do site. 50 mil é o máximo que os buscadores leem em um arquivo. */
export async function listarPublicas(): Promise<{ id: string; titulo: string }[]> {
  const { rows } = await comContexto(VISITANTE, (banco) =>
    banco.query<{ id: string; titulo: string }>(`SELECT o.id, o.titulo ${VALIDAS} AND o.publica ORDER BY o.inicio DESC LIMIT 50000`),
  );
  return rows;
}

async function contar(banco: PoolClient, filtro: Filtro): Promise<number> {
  const { rows } = await banco.query<{ total: number }>(`SELECT count(*)::int AS total ${COM_FILTRO}`, parametros(filtro));
  return rows[0]!.total;
}

/** Tira um filtro por vez; por último, todos. A ordem escolhida fica. */
async function sugerir(banco: PoolClient, { ordem, ...filtro }: Filtro): Promise<Alternativa[]> {
  const { busca, marca, categoria, precoMaximo, ...lugar } = filtro;
  const partes: Filtro[] = [{ precoMaximo }, { busca }, { marca }, { categoria }, lugar].filter((parte) => Object.values(parte).some(Boolean));
  const tentativas = partes.length > 1 ? partes.map((parte) => partes.filter((outra) => outra !== parte)) : [];
  if (partes.length > 0) tentativas.push([]);
  const alternativas: Alternativa[] = [];
  for (const tentativa of tentativas) {
    const outro: Filtro = Object.assign({}, ...tentativa, ordem && { ordem });
    const total = await contar(banco, outro);
    if (total > 0) alternativas.push({ ...outro, total });
  }
  return alternativas;
}
