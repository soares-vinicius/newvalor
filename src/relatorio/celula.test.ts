import { expect, it } from "vitest";
import { celula } from "./celula";

it.each([
  [120, "120"],
  ["Empresa Aurora", "Empresa Aurora"],
  ["Silva; Filhos", '"Silva; Filhos"'],
  ['Casa "Boa"', '"Casa ""Boa"""'],
  ["=1+1", "'=1+1"],
  ["@soma", "'@soma"],
])("escreve %j na planilha", (valor, esperado) => expect(celula(valor)).toBe(esperado));
