import { hojeEmSaoPaulo } from "@/comum/formatar";
import { normalizarNome } from "@/comum/nome";
import { CATEGORIAS } from "./categorias";

/** O que o Parceiro digitou, ainda como texto. */
export type CamposDaOferta = {
  titulo: string;
  categoria: string;
  desconto: string;
  validade: string;
  limiteTotal: string;
  limitePorPessoa: string;
};
export type OfertaValida = {
  titulo: string;
  categoria: string;
  desconto: number;
  /** Último dia em que vale, no horário de São Paulo, como "2027-01-05". */
  validade: string;
  limiteTotal: number;
  limitePorPessoa: number;
};
export type Motivo = "invalido" | "passado" | "acima_do_total";
export type ErrosDaOferta = Partial<Record<keyof CamposDaOferta | "lojas", Motivo>>;

export function validarOferta(
  digitado: CamposDaOferta,
  hoje = hojeEmSaoPaulo(),
): { ok: true; oferta: OfertaValida } | { ok: false; erros: ErrosDaOferta } {
  const titulo = normalizarNome(digitado.titulo);
  const categoria = CATEGORIAS.find(({ valor }) => valor === digitado.categoria)?.valor;
  const desconto = inteiro(digitado.desconto.replace("%", ""), 100);
  const limiteTotal = inteiro(digitado.limiteTotal, 1_000_000);
  const limitePorPessoa = inteiro(digitado.limitePorPessoa, 1_000_000);
  const { validade } = digitado;

  const erros: ErrosDaOferta = {};
  if (!titulo) erros.titulo = "invalido";
  if (!categoria) erros.categoria = "invalido";
  if (!desconto) erros.desconto = "invalido";
  if (!dataExiste(validade)) erros.validade = "invalido";
  else if (validade < hoje) erros.validade = "passado";
  if (!limiteTotal) erros.limiteTotal = "invalido";
  if (!limitePorPessoa) erros.limitePorPessoa = "invalido";
  else if (limiteTotal && limitePorPessoa > limiteTotal) erros.limitePorPessoa = "acima_do_total";

  if (!titulo || !categoria || !desconto || !limiteTotal || !limitePorPessoa || Object.keys(erros).length > 0) {
    return { ok: false, erros };
  }
  return { ok: true, oferta: { titulo, categoria, desconto, validade, limiteTotal, limitePorPessoa } };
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
