import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");
const cor = (nome: string) => css.match(new RegExp(`--${nome}: (#[0-9a-f]{6})`))![1]!;

function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const canal = parseInt(hex.slice(i, i + 2), 16) / 255;
    return canal <= 0.04045 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contraste(a: string, b: string): number {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro! + 0.05) / (escuro! + 0.05);
}

// WCAG 2.2, nível AA: 4,5 para texto e 3 para bordas de campo e foco.
describe("contraste das cores da marca", () => {
  it.each([
    ["texto", "fundo", 4.5],
    ["texto-suave", "fundo", 4.5],
    ["destaque", "fundo", 4.5],
    ["erro", "fundo", 4.5],
    ["azul", "fundo", 4.5],
    ["azul", "superficie", 4.5],
    ["destaque", "acao", 4.5],
    ["destaque", "acao-forte", 4.5],
    ["verde", "superficie", 4.5],
    ["verde", "verde-claro", 4.5],
    ["ambar", "destaque", 4.5],
    ["borda-campo", "fundo", 3],
  ])("%s sobre %s chega a %s", (frente, atras, minimo) => {
    expect(contraste(cor(frente), cor(atras))).toBeGreaterThanOrEqual(minimo);
  });
});
