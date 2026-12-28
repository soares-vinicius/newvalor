import { createHmac } from "node:crypto";
import { segredo } from "@/config/ambiente";

export const ERRO_DO_CPF = "O CPF não é válido. Use só números, até 11.";

/**
 * Devolve 11 números, ou null se for inválido. Completa com zeros à esquerda, que o Excel remove.
 * Não confere os dígitos: Kenai pediu para aceitar qualquer sequência, porque cria perfis de teste (28/12/2026).
 */
export function normalizarCpf(digitado: string): string | null {
  const limpo = digitado.replace(/[\s.-]/g, "");
  return /^\d{1,11}$/.test(limpo) ? limpo.padStart(11, "0") : null;
}

export const formatarCpf = (cpf: string): string => cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");

/** No cadastro, o CPF só é gravado assim. A empresa entra na conta para que duas empresas não possam cruzar pessoas. */
export function protegerCpf(cpf: string, empresaId: string): Buffer {
  return createHmac("sha256", segredo("CPF_SEGREDO")).update(`${empresaId}:${cpf}`).digest();
}
