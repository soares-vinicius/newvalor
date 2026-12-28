import { expect, it } from "vitest";
import { exemploDePreco } from "./exemplo";

const textoDe = (desconto: number) => exemploDePreco({ desconto }).replaceAll("\u00a0", " ");

it("mostra em reais quanto a pessoa paga", () => {
  expect(textoDe(15)).toBe("Em uma compra de R$ 100,00, você paga R$ 85,00.");
  expect(textoDe(100)).toBe("Em uma compra de R$ 100,00, você paga R$ 0,00.");
});
