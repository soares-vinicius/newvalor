/** Gera um número com dígitos corretos na hora do teste. Nenhum CPF fica escrito no repositório. */
export function cpfDeTeste(sequencia: number): string {
  let cpf = String(sequencia).padStart(9, "0");
  for (let volta = 0; volta < 2; volta++) {
    const soma = [...cpf].reduce((total, numero, i) => total + Number(numero) * (cpf.length + 1 - i), 0);
    cpf += ((soma * 10) % 11) % 10;
  }
  return cpf;
}
