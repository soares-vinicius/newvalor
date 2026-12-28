import { expect, it } from "vitest";
import { gerarQr } from "@/cupons/qr";
import { mensagemDoWhatsApp } from "./textos";

const dados = { empresa: "Empresa Aurora", endereco: "https://vantae-demo.vercel.app/convite/0123456789abcdef0123" };

it("a mensagem traz a empresa, o endereço e o passo certo para cada tipo de entrada", () => {
  const comConvite = mensagemDoWhatsApp({ ...dados, conviteLigado: true });
  expect(comConvite).toContain("A Empresa Aurora oferece");
  expect(comConvite).toContain(`Comece aqui: ${dados.endereco}\n`);
  expect(comConvite).toContain("1. Entre com seu CPF e um e-mail seu.");
  expect(mensagemDoWhatsApp({ ...dados, conviteLigado: false })).toContain("1. Entre com o e-mail que a empresa cadastrou.");
});

it("o endereço do convite cabe no QR code", () => {
  expect(gerarQr(dados.endereco).length).toBeGreaterThan(0);
});
