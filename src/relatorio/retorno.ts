import type { Painel } from "./painel";

export type Retorno = {
  custo: number;
  economia: number;
  /** Centavos economizados para cada R$ 1,00 pago, sem arredondar para cima. */
  porReal: number;
};

/** Null se falta o preço ou se a economia está escondida por reunir menos de 10 pessoas. */
export function calcularRetorno({ custo, linhas, total }: Pick<Painel, "custo" | "linhas" | "total">): Retorno | null {
  if (!custo || linhas.length === 0) return null;
  return { custo, economia: total.economia, porReal: Math.floor((total.economia * 100) / custo) };
}
