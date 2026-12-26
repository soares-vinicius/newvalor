/** Tira o caractere nulo, que o Postgres não aceita em texto. Ninguém o digita: só aparece em pedido montado à mão. */
export const semNulo = (texto: string): string => texto.replaceAll("\0", "");
