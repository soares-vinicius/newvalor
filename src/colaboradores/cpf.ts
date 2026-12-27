import { createHmac } from "node:crypto";
import { segredo } from "@/config/ambiente";

export const ERRO_DO_CPF = "O CPF não é válido. Confira os 11 números.";

function digito(base: string): number {
  const soma = [...base].reduce((total, numero, i) => total + Number(numero) * (base.length + 1 - i), 0);
  return ((soma * 10) % 11) % 10;
}

/** Devolve os 11 números, ou null se for inválido. Repõe até três zeros à esquerda, que o Excel remove. */
export function normalizarCpf(digitado: string): string | null {
  const limpo = digitado.replace(/[\s.-]/g, "");
  if (!/^\d{8,11}$/.test(limpo)) return null;
  const cpf = limpo.padStart(11, "0");
  if (/^(\d)\1+$/.test(cpf)) return null;
  const base = cpf.slice(0, 9);
  const primeiro = digito(base);
  return cpf === `${base}${primeiro}${digito(`${base}${primeiro}`)}` ? cpf : null;
}

export const formatarCpf = (cpf: string): string => cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");

/** No cadastro, o CPF só é gravado assim. A empresa entra na conta para que duas empresas não possam cruzar pessoas. */
export function protegerCpf(cpf: string, empresaId: string): Buffer {
  return createHmac("sha256", segredo("CPF_SEGREDO")).update(`${empresaId}:${cpf}`).digest();
}
