import { describe, expect, it } from "vitest";
import { formatarCentavos, formatarData, formatarDataEHora } from "./formatar";

// O Intl separa "R$" do número com espaço que não quebra linha.
const semEspacoFixo = (texto: string) => texto.replace(/\u00a0/g, " ");

describe("formatarCentavos", () => {
  it.each([
    [0, "R$ 0,00"],
    [5, "R$ 0,05"],
    [184300, "R$ 1.843,00"],
  ])("mostra %i centavos como %s", (centavos, esperado) => {
    expect(semEspacoFixo(formatarCentavos(centavos))).toBe(esperado);
  });

  it("recusa valor quebrado, porque dinheiro é guardado em centavos inteiros", () => {
    expect(() => formatarCentavos(10.5)).toThrow("centavos inteiros");
  });
});

describe("formatarData", () => {
  it("mostra a data de São Paulo, não a de UTC", () => {
    expect(formatarData(new Date("2027-01-05T02:59:59Z"))).toBe("04/01/2027");
    expect(formatarData(new Date("2027-01-05T03:00:00Z"))).toBe("05/01/2027");
    expect(formatarDataEHora(new Date("2027-01-05T02:59:59Z"))).toMatch(/^04\/01\/2027,? 23:59$/);
  });
});
