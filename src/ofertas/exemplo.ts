import { formatarCentavos } from "@/comum/formatar";

const COMPRA = 100_00;

/** Quanto a pessoa paga em uma compra comum, para ela não precisar fazer a conta. */
export function exemploDePreco({ desconto }: { desconto: number }): string {
  const paga = COMPRA - Math.floor((COMPRA * desconto) / 100);
  return `Em uma compra de ${formatarCentavos(COMPRA)}, você paga ${formatarCentavos(paga)}.`;
}
