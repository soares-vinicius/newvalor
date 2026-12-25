/** Tira espaços sobrando. Null se ficar vazio ou passar de 120 letras. */
export function normalizarNome(digitado: string): string | null {
  const nome = digitado.trim().replace(/\s+/g, " ");
  return nome && nome.length <= 120 ? nome : null;
}
