// Mais restrito que a norma: sem os sinais que formam endereço de site, que sairiam em mensagens oficiais.
const FORMATO = /^[^\s@\0<>()[\]:;,\\"/]+@[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+$/u;

/** Devolve o e-mail em minúsculas e sem espaços nas pontas, ou null se for inválido. */
export function normalizarEmail(digitado: string): string | null {
  const email = digitado.trim().toLowerCase();
  return email.length <= 254 && FORMATO.test(email) ? email : null;
}
