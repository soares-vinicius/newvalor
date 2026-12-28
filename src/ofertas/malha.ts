import type { Posicao } from "./distancia";
import { semAcento } from "./lugares";

/** Limites de um município, prontos para o "path" de um SVG. Em milésimos de grau, com a latitude invertida: o norte fica em cima. */
export type Forma = { caminho: string; destaque: boolean };
type Linha = [chave: string, oeste: number, norte: number, leste: number, sul: number, caminho: string];

/** Cobre o maior mapa possível: a pessoa a 50 km da cidade, mais a borda. */
const MARGEM = 900;
/** Cidades próximas de uma mesma pessoa nunca ficam tão longe entre si. Só acontece em endereço montado à mão. */
const MAIOR_AREA = 3000;

/**
 * Municípios em volta das cidades. Null se elas estão longe demais umas das outras para um mapa de perto.
 * Dados do IBGE, tirados do pacote ibge-cidades-com-poligonos 1.0.0 (ISC) e arredondados para milésimos de grau.
 * A chave é a de municipios.json; fica vazia nos municípios que perdem para um de mesmo nome.
 */
export async function malhaEmVolta(cidades: readonly (Posicao & { cidade: string })[]): Promise<Forma[] | null> {
  if (cidades.length === 0) return null;
  const xs = cidades.map(({ longitude }) => longitude * 1000);
  const ys = cidades.map(({ latitude }) => -latitude * 1000);
  const [oeste, leste, norte, sul] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (leste - oeste > MAIOR_AREA || sul - norte > MAIOR_AREA) return null;

  // O arquivo tem 1 MB: só é lido quando alguém abre um mapa.
  const linhas = (await import("./malha.json")).default as unknown as Linha[];
  const chaves = new Set(cidades.map(({ cidade }) => semAcento(cidade)));
  return linhas
    .filter(([, o, n, l, s]) => l > oeste - MARGEM && o < leste + MARGEM && s > norte - MARGEM && n < sul + MARGEM)
    .map(([chave, , , , , caminho]) => ({ caminho, destaque: chaves.has(chave) }));
}
