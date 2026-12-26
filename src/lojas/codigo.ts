import { createHmac, randomInt } from "node:crypto";
import { segredo } from "@/config/ambiente";

const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sem 0, O, 1, I e L, que se confundem

/** Código que identifica a loja no caixa, no formato ABCD-2345. */
export function gerarCodigo(): string {
  const letras = Array.from({ length: 8 }, () => LETRAS[randomInt(LETRAS.length)]).join("");
  return `${letras.slice(0, 4)}-${letras.slice(4)}`;
}

/** Só este resumo vai para o banco. Aceita minúsculas, espaços e falta do traço. */
export function protegerCodigo(codigo: string): string {
  return resumir(limparCodigo(codigo)).toString("hex");
}

/** Conta os cupons errados de cada loja sem gravar qual é ela. */
export function chaveDeTentativas(lojaId: string): Buffer {
  return resumir(`cupom-errado:${lojaId}`);
}

function limparCodigo(codigo: string): string {
  return codigo.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function resumir(texto: string): Buffer {
  return createHmac("sha256", segredo("LOJA_SEGREDO")).update(texto).digest();
}
