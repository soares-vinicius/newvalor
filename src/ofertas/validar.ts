import { hojeEmSaoPaulo, lerCentavos } from "@/comum/formatar";
import { normalizarNome } from "@/comum/nome";
import { CATEGORIAS } from "./categorias";
import { TIPOS, type Vantagem } from "./vantagem";

export type FormaDeUso = "cupom" | "codigo";

/** O que o Parceiro digitou, ainda como texto. */
export type CamposDaOferta = {
  titulo: string;
  descricao: string;
  /** O que fica fora do desconto. Aparece em destaque ao lado do botão. */
  naoValePara: string;
  /** Opcional. O menor valor que a pessoa paga, já com a vantagem. */
  precoInicial: string;
  categoria: string;
  /** Um de TIPOS. Só os campos do tipo escolhido são lidos. */
  tipo: string;
  /** Em %. */
  desconto: string;
  descontoEmReais: string;
  leve: string;
  pague: string;
  /** O brinde ou o serviço. */
  beneficio: string;
  /** Em %. */
  cashback: string;
  validade: string;
  /** "cupom" ou "codigo". */
  forma: string;
  codigoPromocional: string;
  limiteTotal: string;
  limitePorPessoa: string;
  imagemDescricao: string;
  /** Separadas por vírgula. */
  etiquetas: string;
  /** "sim" ou vazio. */
  publica: string;
  tituloBusca: string;
  descricaoBusca: string;
};
export type OfertaValida = {
  titulo: string;
  descricao: string;
  /** O que fica fora do desconto. Aparece em destaque ao lado do botão. */
  naoValePara: string;
  /** Null se o Parceiro não informou. */
  precoInicialCentavos: number | null;
  categoria: string;
  /** Último dia em que vale, no horário de São Paulo, como "2027-01-05". */
  validade: string;
  forma: FormaDeUso;
  codigoPromocional: string | null;
  limiteTotal: number;
  limitePorPessoa: number;
  imagemDescricao: string;
  etiquetas: string[];
  publica: boolean;
  tituloBusca: string;
  descricaoBusca: string;
} & Vantagem;
export type Motivo = "invalido" | "nao_menor" | "so_com_cupom" | "passado" | "acima_do_total" | "abaixo_dos_gerados";
export type ErrosDaOferta = Partial<Record<keyof CamposDaOferta | "lojas" | "imagem", Motivo>>;

export const LIMITES = {
  descricao: 1000,
  naoValePara: 300,
  /** A mesma da coluna no banco. */
  beneficio: 80,
  imagemDescricao: 200,
  tituloBusca: 60,
  descricaoBusca: 160,
  etiquetas: 8,
  etiqueta: 30,
  /** Em bytes. O mesmo da coluna no banco. */
  imagem: 300_000,
} as const;

export function validarOferta(
  digitado: CamposDaOferta,
  hoje = hojeEmSaoPaulo(),
): { ok: true; oferta: OfertaValida } | { ok: false; erros: ErrosDaOferta } {
  const titulo = normalizarNome(digitado.titulo);
  const categoria = CATEGORIAS.find(({ valor }) => valor === digitado.categoria)?.valor;
  const { vantagem, erros: errosDaVantagem } = lerVantagem(digitado);
  const forma = digitado.forma === "cupom" || digitado.forma === "codigo" ? digitado.forma : null;
  const limiteTotal = inteiro(digitado.limiteTotal, 1_000_000);
  // O código da marca é entregue uma vez só para cada pessoa.
  const limitePorPessoa = forma === "codigo" ? 1 : inteiro(digitado.limitePorPessoa, 1_000_000);
  const codigoPromocional = forma === "codigo" ? digitado.codigoPromocional.trim() : null;
  const etiquetas = lerEtiquetas(digitado.etiquetas);
  const { validade } = digitado;
  // O navegador envia quebra de linha com dois caracteres; conta como um, igual ao que a pessoa vê.
  const descricao = digitado.descricao.replace(/\r\n?/g, "\n").trim();
  const naoValePara = umaLinha(digitado.naoValePara);
  const precoInicialCentavos = lerCentavos(digitado.precoInicial);
  const [imagemDescricao, tituloBusca, descricaoBusca] = [digitado.imagemDescricao, digitado.tituloBusca, digitado.descricaoBusca].map(
    umaLinha,
  ) as [string, string, string];

  const erros: ErrosDaOferta = { ...errosDaVantagem };
  if (!titulo) erros.titulo = "invalido";
  if (descricao.length > LIMITES.descricao) erros.descricao = "invalido";
  if (naoValePara.length > LIMITES.naoValePara) erros.naoValePara = "invalido";
  if (precoInicialCentavos === null && digitado.precoInicial.trim()) erros.precoInicial = "invalido";
  if (!categoria) erros.categoria = "invalido";
  if (!dataExiste(validade)) erros.validade = "invalido";
  else if (validade < hoje) erros.validade = "passado";
  if (!forma) erros.forma = "invalido";
  if (codigoPromocional !== null && !/^[\p{L}\p{N}._-]{3,30}$/u.test(codigoPromocional)) erros.codigoPromocional = "invalido";
  if (!limiteTotal) erros.limiteTotal = "invalido";
  if (!limitePorPessoa) erros.limitePorPessoa = "invalido";
  else if (limiteTotal && limitePorPessoa > limiteTotal) erros.limitePorPessoa = "acima_do_total";
  if (imagemDescricao.length > LIMITES.imagemDescricao) erros.imagemDescricao = "invalido";
  if (etiquetas.length > LIMITES.etiquetas || etiquetas.some((etiqueta) => etiqueta.length > LIMITES.etiqueta)) {
    erros.etiquetas = "invalido";
  }
  if (tituloBusca.length > LIMITES.tituloBusca) erros.tituloBusca = "invalido";
  if (descricaoBusca.length > LIMITES.descricaoBusca) erros.descricaoBusca = "invalido";

  if (!titulo || !categoria || !vantagem || !forma || !limiteTotal || !limitePorPessoa || Object.keys(erros).length > 0) {
    return { ok: false, erros };
  }
  return {
    ok: true,
    oferta: {
      titulo,
      descricao,
      naoValePara,
      precoInicialCentavos,
      categoria,
      ...vantagem,
      validade,
      forma,
      codigoPromocional,
      limiteTotal,
      limitePorPessoa,
      imagemDescricao,
      etiquetas,
      publica: digitado.publica === "sim",
      tituloBusca,
      descricaoBusca,
    },
  };
}

/** Dados de outro tipo, que ficaram digitados, são ignorados. */
function lerVantagem(digitado: CamposDaOferta): { vantagem: Vantagem | null; erros: ErrosDaOferta } {
  const tipo = TIPOS.find(({ valor }) => valor === digitado.tipo)?.valor;
  if (!tipo) return { vantagem: null, erros: { tipo: "invalido" } };
  const vantagem: Vantagem = { tipo, desconto: null, descontoCentavos: null, leve: null, pague: null, beneficio: null, cashback: null };
  const erros: ErrosDaOferta = {};
  if (tipo === "percentual") {
    vantagem.desconto = inteiro(digitado.desconto.replace("%", ""), 100);
    if (!vantagem.desconto) erros.desconto = "invalido";
  } else if (tipo === "valor") {
    vantagem.descontoCentavos = lerCentavos(digitado.descontoEmReais);
    if (!vantagem.descontoCentavos) erros.descontoEmReais = "invalido";
  } else if (tipo === "leve_pague") {
    vantagem.leve = inteiro(digitado.leve, 99);
    vantagem.pague = inteiro(digitado.pague, 99);
    if (!vantagem.leve || vantagem.leve < 2) erros.leve = "invalido";
    if (!vantagem.pague) erros.pague = "invalido";
    else if (vantagem.leve && !erros.leve && vantagem.pague >= vantagem.leve) erros.pague = "nao_menor";
  } else if (tipo === "brinde" || tipo === "servico") {
    vantagem.beneficio = umaLinha(digitado.beneficio);
    if (!vantagem.beneficio || vantagem.beneficio.length > LIMITES.beneficio) erros.beneficio = "invalido";
  } else if (tipo === "cashback") {
    vantagem.cashback = inteiro(digitado.cashback.replace("%", ""), 100);
    if (!vantagem.cashback) erros.cashback = "invalido";
    // Com o código da marca, o caixa da Nexo não sabe o valor da compra.
    if (digitado.forma === "codigo") erros.tipo = "so_com_cupom";
  }
  return { vantagem: Object.keys(erros).length > 0 ? null : vantagem, erros };
}

const umaLinha = (texto: string) => texto.trim().replace(/\s+/g, " ");

/** "#Pizza, família , pizza" vira ["pizza", "família"]. */
function lerEtiquetas(texto: string): string[] {
  const limpas = texto.split(/[,\n]/).map((parte) => umaLinha(parte.replaceAll("#", "")).toLocaleLowerCase("pt-BR"));
  return [...new Set(limpas.filter(Boolean))];
}

/** Número inteiro de 1 até o máximo, ou null. */
function inteiro(texto: string, maximo: number): number | null {
  const limpo = texto.trim();
  if (!/^\d{1,9}$/.test(limpo)) return null;
  const numero = Number(limpo);
  return numero >= 1 && numero <= maximo ? numero : null;
}

/** Recusa também dia que não existe, como 30 de fevereiro. */
function dataExiste(texto: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const data = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(texto);
}
