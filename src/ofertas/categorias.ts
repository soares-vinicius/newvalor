/** Categorias das promoções. O valor vai para o banco e para o relatório do RH; o rótulo aparece na tela.
 * Cada valor tem um desenho com o mesmo nome em src/app/icone.tsx. */
export const CATEGORIAS = [
  { valor: "alimentacao", rotulo: "Alimentação" },
  { valor: "casa", rotulo: "Casa e construção" },
  { valor: "educacao", rotulo: "Educação" },
  { valor: "lazer", rotulo: "Lazer" },
  { valor: "mercado", rotulo: "Mercado" },
  { valor: "moda", rotulo: "Moda" },
  { valor: "saude", rotulo: "Saúde" },
  { valor: "servicos", rotulo: "Serviços" },
  { valor: "viagens", rotulo: "Viagens" },
  { valor: "outros", rotulo: "Outros" },
] as const;

export type Categoria = (typeof CATEGORIAS)[number]["valor"];

/** Categoria desconhecida, de um dado antigo, vira "outros". */
export function categoriaConhecida(valor: string): Categoria {
  return CATEGORIAS.find((categoria) => categoria.valor === valor)?.valor ?? "outros";
}

export function nomeDaCategoria(valor: string): string {
  if (valor === "demais") return "Demais categorias"; // só no relatório do RH
  return CATEGORIAS.find((categoria) => categoria.valor === valor)?.rotulo ?? valor;
}
