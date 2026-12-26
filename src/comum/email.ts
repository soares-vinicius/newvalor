const FORMATO = /^[^\s@\0]+@[^\s@\0]+\.[^\s@\0]+$/;

/** Devolve o e-mail em minúsculas e sem espaços nas pontas, ou null se for inválido. */
export function normalizarEmail(digitado: string): string | null {
  const email = digitado.trim().toLowerCase();
  return email.length <= 254 && FORMATO.test(email) ? email : null;
}
