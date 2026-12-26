/** Texto que começa como fórmula ganha um apóstrofo, para a planilha não executá-lo. */
export function celula(valor: string | number): string {
  const texto = String(valor).replace(/^(?=[=+\-@\t\r])/, "'");
  return /[;"\r\n]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}
