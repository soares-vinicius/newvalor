import { expect, it } from "vitest";
import { ordenarPorDistancia, RAIO_KM } from "./distancia";
import { localizarCidades } from "./lugares";

const PRACA_DA_SE = { latitude: -23.5505, longitude: -46.6333 };

it("acha a cidade com ou sem acento e ignora a que não existe", () => {
  const nomes = ["São Paulo", "SAO  PAULO", "Mogi-Mirim", "Lugar Nenhum", "constructor", ""];
  expect(localizarCidades(nomes).map(({ cidade }) => cidade)).toEqual(["São Paulo", "SAO  PAULO", "Mogi-Mirim"]);
});

it("nome repetido em mais de um estado fica com o município mais populoso", () => {
  const [campoGrande] = localizarCidades(["Campo Grande"]);
  expect(campoGrande!.longitude).toBeCloseTo(-54.6, 0); // Mato Grosso do Sul, não Alagoas
});

it("ordena da mais próxima para a mais distante, com a distância em quilômetros", () => {
  const perto = ordenarPorDistancia(PRACA_DA_SE, localizarCidades(["Rio de Janeiro", "Campinas", "São Paulo", "Santos"]));
  expect(perto.map(({ cidade }) => cidade)).toEqual(["São Paulo", "Santos", "Campinas", "Rio de Janeiro"]);
  expect(perto[0]!.km).toBeLessThan(5);
  expect(perto[1]!.km).toBeGreaterThan(RAIO_KM);
  expect(perto[3]!.km).toBeGreaterThan(350);
  expect(perto[3]!.km).toBeLessThan(370);
});
