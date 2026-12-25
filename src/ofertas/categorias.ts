/** Categorias das promoções. O valor vai para o banco e para o relatório do RH; o rótulo aparece na tela. */
export const CATEGORIAS = [
  { valor: "alimentacao", rotulo: "Alimentação" },
  { valor: "casa", rotulo: "Casa e construção" },
  { valor: "educacao", rotulo: "Educação" },
  { valor: "lazer", rotulo: "Lazer" },
  { valor: "mercado", rotulo: "Mercado" },
  { valor: "moda", rotulo: "Moda" },
  { valor: "saude", rotulo: "Saúde" },
  { valor: "servicos", rotulo: "Serviços" },
  { valor: "outros", rotulo: "Outros" },
] as const;

export function nomeDaCategoria(valor: string): string {
  return CATEGORIAS.find((categoria) => categoria.valor === valor)?.rotulo ?? valor;
}
