/** CNPJ fictício e válido, diferente para cada número. */
export function cnpjDeTeste(numero: number): string {
  let cnpj = `SENHA${numero.toString(36).toUpperCase().slice(-7)}`;
  for (const pesos of [[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]]) {
    const resto = pesos.reduce((soma, peso, i) => soma + (cnpj.charCodeAt(i) - 48) * peso, 0) % 11;
    cnpj += resto < 2 ? 0 : 11 - resto;
  }
  return cnpj;
}
