import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { gerarQr } from "./qr";

// Desenhos lidos de volta com um leitor independente (OpenCV) quando este arquivo foi escrito.
it.each([
  ["VANTAE", 21, "63c889287dcc0789"],
  ["https://a.co/loja#cupom=A1", 25, "c27b6acb158385e5"],
  ["http://localhost:3000/loja#cupom=A1B2C3D4E5F6", 33, "bdafe11091eb7fdb"],
  ["https://vantae-demo.vercel.app/loja#cupom=A1B2C3D4E5F6", 33, "2b4e55fa3471bc1d"],
  ["https://vantae-demo.vercel.app/loja#cupom=A1B2C3D4E5F6xxxxxxxxxxxxxxxxxxxxxxxxx", 37, "3a803383af78a173"],
  ["https://vantae-demo.vercel.app/ção#yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy", 41, "ef11f208d01dd2d9"],
])("desenha %s igual ao que o leitor confirmou", (texto, lado, resumo) => {
  const desenho = gerarQr(texto);
  expect(desenho).toHaveLength(lado);
  const linhas = desenho.map((linha) => linha.map(Number).join("")).join("\n");
  expect(createHash("sha256").update(linhas).digest("hex").slice(0, 16)).toBe(resumo);
});

it("recusa texto que não cabe", () => {
  expect(() => gerarQr("x".repeat(107))).toThrow("longo demais");
});
