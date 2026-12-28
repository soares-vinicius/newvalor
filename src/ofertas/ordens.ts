/** Como a pessoa pode ordenar as promoções. O valor aparece no endereço da página. */
export const ORDENS = [
  { valor: "novas", rotulo: "Mais novas" },
  { valor: "antigas", rotulo: "Mais antigas" },
  { valor: "maior-desconto", rotulo: "Maior desconto" },
  { valor: "menor-desconto", rotulo: "Menor desconto" },
  { valor: "menor-preco", rotulo: "Menor preço" },
  { valor: "a-z", rotulo: "Nome, de A a Z" },
  { valor: "z-a", rotulo: "Nome, de Z a A" },
] as const;

export type Ordem = (typeof ORDENS)[number]["valor"];
