import { expect, it } from "vitest";
import { exemploDePreco } from "./exemplo";

const textoDe = (vantagem: Parameters<typeof exemploDePreco>[0]) => exemploDePreco(vantagem)?.replaceAll("\u00a0", " ");
const percentual = (desconto: number) => ({ tipo: "percentual", desconto, descontoCentavos: null, cashback: null }) as const;
const valor = (descontoCentavos: number) => ({ tipo: "valor", desconto: null, descontoCentavos, cashback: null }) as const;

it("mostra em reais quanto a pessoa paga", () => {
  expect(textoDe(percentual(15))).toBe("Em uma compra de R$ 100,00, você paga R$ 85,00.");
  expect(textoDe(percentual(100))).toBe("Em uma compra de R$ 100,00, você paga R$ 0,00.");
  expect(textoDe(valor(50_00))).toBe("Em uma compra de R$ 100,00, você paga R$ 50,00.");
});

it("o desconto em reais nunca passa do valor da compra do exemplo", () => {
  expect(textoDe(valor(150_00))).toBe("Em uma compra de R$ 300,00, você paga R$ 150,00.");
});

it("não inventa conta para brinde, frete, serviço ou leve e pague", () => {
  for (const tipo of ["leve_pague", "brinde", "frete_gratis", "servico"] as const) {
    expect(exemploDePreco({ tipo, desconto: null, descontoCentavos: null, cashback: null })).toBeNull();
  }
});

it("no cashback, diz que a pessoa paga tudo e que é uma simulação", () => {
  expect(textoDe({ tipo: "cashback", desconto: null, descontoCentavos: null, cashback: 10 })).toBe(
    "Em uma compra de R$ 100,00, você paga tudo e junta R$ 10,00 de saldo. É uma simulação: nenhum dinheiro é pago.",
  );
});
