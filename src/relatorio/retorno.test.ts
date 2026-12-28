import { expect, it } from "vitest";
import { calcularRetorno } from "./retorno";

const linha = { categoria: "mercado", pessoas: 20, cupons: 20, economia: 60000 };
const com = (custo: number | null, economia: number) =>
  calcularRetorno({ custo, linhas: [{ ...linha, economia }], total: { cupons: 20, economia } });

it.each([
  [40000, 60000, 150],
  [48000, 341180, 710], // 710,79: não arredonda para cima
  [40000, 16000, 40], // prejuízo aparece como é
])("custo %i e economia %i: %i centavos por real", (custo, economia, porReal) => {
  expect(com(custo, economia)).toEqual({ custo, economia, porReal });
});

it("sem preço ou com a economia escondida, não há retorno", () => {
  expect(com(null, 60000)).toBeNull();
  expect(calcularRetorno({ custo: 40000, linhas: [], total: { cupons: 0, economia: 0 } })).toBeNull();
});
