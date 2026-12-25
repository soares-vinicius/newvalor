const PESOS = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

/** Cada caractere vale seu código ASCII menos 48: "0" é 0, "A" é 17. */
function digito(base: string): string {
  const pesos = PESOS.slice(PESOS.length - base.length);
  const resto = [...base].reduce((soma, letra, i) => soma + (letra.charCodeAt(0) - 48) * pesos[i]!, 0) % 11;
  return String(resto < 2 ? 0 : 11 - resto);
}

/**
 * Devolve o CNPJ sem pontuação, ou null se for inválido.
 * Aceita letras nas 12 primeiras posições, como a Receita emite desde julho de 2026.
 */
export function normalizarCnpj(digitado: string): string | null {
  const cnpj = digitado.replace(/[\s./-]/g, "").toUpperCase();
  if (!/^[0-9A-Z]{12}\d{2}$/.test(cnpj) || /^0+$/.test(cnpj)) return null;
  const base = cnpj.slice(0, 12);
  const primeiro = digito(base);
  return cnpj === base + primeiro + digito(base + primeiro) ? cnpj : null;
}

export function formatarCnpj(cnpj: string): string {
  return cnpj.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5");
}
