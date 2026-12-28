import { expect, it } from "vitest";
import { localizarCidades } from "./lugares";
import { malhaEmVolta } from "./malha";
import { montarMapa } from "./mapa";

const comOfertas = (cidades: Record<string, number[]>) =>
  Object.entries(cidades).flatMap(([cidade, numeros]) =>
    localizarCidades([cidade]).map((lugar) => ({ ...lugar, numeros, ofertas: [] })),
  );
const PRACA_DA_SE = { latitude: -23.5505, longitude: -46.6333 };

it("põe cada cidade no lugar: norte em cima, leste à direita, tudo dentro do mapa", () => {
  const { pontos, pessoa } = montarMapa(comOfertas({ "São Paulo": [1, 2], Santos: [2], Jundiaí: [3] }), PRACA_DA_SE);
  const [saoPaulo, santos, jundiai] = pontos;
  expect(pontos.map(({ total }) => total)).toEqual([2, 1, 1]);
  expect(santos!.y).toBeGreaterThan(saoPaulo!.y);
  expect(santos!.x).toBeGreaterThan(saoPaulo!.x);
  expect(jundiai!.y).toBeLessThan(saoPaulo!.y);
  for (const { x, y } of [...pontos, pessoa!]) {
    expect(Math.min(x, y)).toBeGreaterThan(0.1);
    expect(Math.max(x, y)).toBeLessThan(0.9);
  }
});

it("cidades juntas demais para o dedo viram um ponto, e a promoção que vale nas duas conta uma vez", () => {
  const { pontos } = montarMapa(comOfertas({ "Santo André": [1, 2], "São Caetano do Sul": [2, 3], Santos: [4] }));
  expect(pontos.map(({ total, cidades }) => [total, cidades.map(({ cidade }) => cidade)])).toEqual([
    [3, ["Santo André", "São Caetano do Sul"]],
    [1, ["Santos"]],
  ]);
});

it("sem posição, ou com a pessoa longe, mostra só as cidades", () => {
  const cidades = comOfertas({ Santos: [1] });
  expect(montarMapa(cidades).pessoa).toBeNull();
  const longe = montarMapa(cidades, { latitude: -3.119, longitude: -60.0217 });
  expect(longe.pessoa).toBeNull();
  expect(longe.pontos[0]).toMatchObject({ x: expect.closeTo(0.5), y: expect.closeTo(0.5) });
});

it("traz os municípios em volta e destaca só os que têm promoção", async () => {
  const formas = (await malhaEmVolta(localizarCidades(["Santos", "SAO PAULO"])))!;
  expect(formas.filter(({ destaque }) => destaque)).toHaveLength(2);
  expect(formas.length).toBeGreaterThan(50);
  expect(formas.length).toBeLessThan(400);
  expect(formas.every(({ caminho }) => /^M-?\d+ -?\d+l[-\d ]+z/.test(caminho))).toBe(true);
});

it("sem cidade, ou com cidades de lados opostos do país, não há mapa", async () => {
  expect(await malhaEmVolta([])).toBeNull();
  expect(await malhaEmVolta(localizarCidades(["Manaus", "Porto Alegre"]))).toBeNull();
});
