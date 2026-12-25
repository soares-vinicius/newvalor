import { describe, expect, it } from "vitest";
import { formatarCnpj, normalizarCnpj } from "./cnpj";

describe("normalizarCnpj", () => {
  it.each([
    ["11.222.333/0001-81", "11222333000181"],
    [" 11222333000181 ", "11222333000181"],
    // Exemplo publicado pela Receita Federal para o formato com letras.
    ["12.ABC.345/01DE-35", "12ABC34501DE35"],
    ["12.abc.345/01de-35", "12ABC34501DE35"],
  ])("aceita %s", (digitado, esperado) => {
    expect(normalizarCnpj(digitado)).toBe(esperado);
  });

  it.each([
    ["dígito errado", "11.222.333/0001-82"],
    ["dígito errado com letras", "12.ABC.345/01DE-53"],
    ["números trocados de lugar", "11.222.333/0010-81"],
    ["curto", "11.222.333/0001-8"],
    ["só zeros", "00.000.000/0000-00"],
    ["letra no dígito", "12.ABC.345/01DE-3A"],
    ["vazio", ""],
  ])("recusa %s", (_, digitado) => {
    expect(normalizarCnpj(digitado)).toBeNull();
  });
});

it("formatarCnpj põe a pontuação", () => {
  expect(formatarCnpj("12ABC34501DE35")).toBe("12.ABC.345/01DE-35");
});
