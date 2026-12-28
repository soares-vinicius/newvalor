import { describe, expect, it } from "vitest";
import { interpretar } from "./interpretar";

const CLUBE = { cidades: ["São Paulo", "Santos", "Campinas"], marcas: ["Cantina Exemplo", "Cine Exemplo", "Mercado Exemplo"] };
const ler = (pergunta: string) => interpretar(pergunta, CLUBE);

it("entende o exemplo do pedido: perto e até um valor", () => {
  expect(ler("O que vale perto de mim por até R$ 50?")).toEqual({ assunto: "promocoes", filtro: { precoMaximo: 50_00 }, perto: true });
});

describe("preço", () => {
  it.each([
    ["almoço até 30 reais", 30_00],
    ["almoço por menos de R$ 29,90", 29_90],
    ["tenho 1.200 reais para viagens", 1200_00],
    ["cinema com R$20", 20_00],
    ["no máximo 40", 40_00],
    ["algo de 50 reais", 50_00],
  ])("%s", (pergunta, centavos) => {
    expect(ler(pergunta)).toMatchObject({ filtro: { precoMaximo: centavos } });
  });

  it.each([
    "até 50% de desconto",
    "promoções até 31/12",
    "promoções até 20 de janeiro",
    "restaurante até 10 km",
    "R$ 20 de desconto em luminárias",
    "desconto de 20 reais",
    "acima de R$ 100",
    "a partir de 50 reais",
    "até 0 reais",
  ])("não confunde com preço: %s", (pergunta) => {
    const lida = ler(pergunta);
    expect(lida.assunto === "promocoes" ? lida.filtro.precoMaximo : undefined).toBeUndefined();
  });
});

describe("lugar", () => {
  it.each([
    ["restaurante em sao paulo", "São Paulo"],
    ["o que tem perto de Santos?", "Santos"],
    ["mercado campinas", "Campinas"],
    ["cinema em Belo Horizonte", "Belo Horizonte"],
    ["cinema em belo horizonte", "Belo Horizonte"],
  ])("%s", (pergunta, cidade) => {
    expect(ler(pergunta)).toMatchObject({ filtro: { cidade }, perto: false });
  });

  it.each(["farmácia aqui perto", "farmácia próxima", "farmácia na minha região"])("%s pede a localização", (pergunta) => {
    expect(ler(pergunta)).toMatchObject({ perto: true });
  });

  it("palavra comum depois de 'em' não vira cidade", () => {
    expect(ler("desconto em roupas")).toEqual({ assunto: "promocoes", filtro: { categoria: "moda" }, perto: false });
  });
});

describe("o que a pessoa procura", () => {
  it("palavra geral vira categoria", () => {
    expect(ler("Onde posso comer?")).toEqual({ assunto: "promocoes", filtro: { categoria: "alimentacao" }, perto: false });
  });

  it("palavra específica é buscada, com a categoria de reserva", () => {
    expect(ler("Quero pizza")).toEqual({ assunto: "promocoes", filtro: { busca: "pizza" }, reserva: "alimentacao", perto: false });
    expect(ler("tem luminárias em Santos?")).toEqual({ assunto: "promocoes", filtro: { busca: "luminária", cidade: "Santos" }, perto: false });
  });

  it.each([
    ["quero um tênis", "tênis"],
    ["óculos", "óculos"],
    ["frete grátis", "frete grátis"],
    ["celulares", "celular"],
    ["hotéis", "hotel"],
    ["cafés", "café"],
    ["onde almoçar?", "almoço"],
    ["presente para minha mãe", "presente"],
  ])("a busca de %s é %s", (pergunta, busca) => {
    expect(ler(pergunta)).toMatchObject({ filtro: { busca } });
  });

  it("reconhece a loja pelo nome inteiro, sem acento nem maiúscula", () => {
    expect(ler("o que tem na cantina exemplo")).toEqual({ assunto: "promocoes", filtro: { marca: "Cantina Exemplo" }, perto: false });
  });

  it.each([
    ["maiores descontos em lazer", "maior-desconto"],
    ["novidades de lazer", "novas"],
    ["lazer mais barato", "menor-preco"],
  ])("%s", (pergunta, ordem) => {
    expect(ler(pergunta)).toEqual({ assunto: "promocoes", filtro: { categoria: "lazer", ordem }, perto: false });
  });

  it("pergunta aberta mostra os maiores descontos", () => {
    expect(ler("Quais promoções valem hoje?")).toEqual({ assunto: "promocoes", filtro: { ordem: "maior-desconto" }, perto: false });
  });
});

it.each([
  ["Quanto eu já economizei?", "economia"],
  ["Quais são os meus cupons?", "cupons"],
  ["Tenho algum cupom ativo?", "cupons"],
  ["Como eu uso o cupom?", "ajuda"],
  ["como funciona", "ajuda"],
  ["", "nada"],
  ["oi, tudo bem?", "nada"],
  ["?!", "nada"],
])("%s: %s", (pergunta, assunto) => {
  expect(ler(pergunta)).toEqual({ assunto });
});
