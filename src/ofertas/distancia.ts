export type Posicao = { latitude: number; longitude: number };
export type Lugar = Posicao & { cidade: string };
export type LugarPerto = { cidade: string; km: number };

/** Até onde uma cidade conta como próxima, em linha reta até o centro dela. */
export const RAIO_KM = 50;

/** Da cidade mais próxima para a mais distante. Roda no aparelho da pessoa: a posição dela não vai para o servidor. */
export function ordenarPorDistancia(posicao: Posicao, lugares: readonly Lugar[]): LugarPerto[] {
  return lugares
    .map((lugar) => ({ cidade: lugar.cidade, km: distanciaEmKm(posicao, lugar) }))
    .sort((a, b) => a.km - b.km);
}

/** Fórmula de haversine. */
export function distanciaEmKm(a: Posicao, b: Posicao): number {
  const rad = (graus: number) => (graus * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
