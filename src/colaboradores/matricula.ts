export const ERRO_DA_MATRICULA = "Confira a matrícula. Use até 20 letras e números.";

/** Letras maiúsculas, sem espaços e sem os zeros à esquerda, que o Excel remove. Null se for inválida. */
export function normalizarMatricula(digitada: string): string | null {
  const limpa = digitada.replace(/\s/g, "").toUpperCase().replace(/^0+(?=.)/, "");
  return /^[0-9A-Z][0-9A-Z.-]{0,19}$/.test(limpa) ? limpa : null;
}
