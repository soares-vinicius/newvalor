import { formatarCentavos } from "@/comum/formatar";
import type { Vantagem } from "./vantagem";

const COMPRA = 100_00;

type Valores = Pick<Vantagem, "tipo" | "desconto" | "descontoCentavos" | "cashback">;

/** Quanto a pessoa paga em uma compra comum, para ela não precisar fazer a conta. Null quando a vantagem não é um valor. */
export function exemploDePreco({ tipo, desconto, descontoCentavos, cashback }: Valores): string | null {
  if (tipo === "percentual") return texto(COMPRA, Math.floor((COMPRA * (desconto ?? 0)) / 100));
  // A compra do exemplo precisa ser maior que o desconto.
  if (tipo === "valor") return texto(Math.max(COMPRA, (descontoCentavos ?? 0) * 2), descontoCentavos ?? 0);
  if (tipo === "cashback") {
    const saldo = Math.floor((COMPRA * (cashback ?? 0)) / 100);
    return `Em uma compra de ${formatarCentavos(COMPRA)}, você paga tudo e junta ${formatarCentavos(saldo)} de saldo. É uma simulação: nenhum dinheiro é pago.`;
  }
  return null;
}

const texto = (compra: number, desconto: number) =>
  `Em uma compra de ${formatarCentavos(compra)}, você paga ${formatarCentavos(compra - desconto)}.`;
