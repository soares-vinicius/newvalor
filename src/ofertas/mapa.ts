import { distanciaEmKm, RAIO_KM, type Posicao } from "./distancia";
import type { Vantagem } from "./vantagem";

export type OfertaNoMapa = { id: string; titulo: string; marca: string } & Vantagem;
export type CidadeNoMapa = {
  cidade: string;
  /** Números das promoções da cidade. A mesma promoção tem o mesmo número em todas as cidades. */
  numeros: number[];
  /** As de maior desconto em %; depois, as de outros tipos. */
  ofertas: OfertaNoMapa[];
};
export type CidadeLocalizada = CidadeNoMapa & Posicao;
/** Um ponto do mapa. "x" e "y" vão de 0 a 1, a partir do canto de cima à esquerda. */
export type Ponto = { x: number; y: number; total: number; cidades: CidadeLocalizada[] };
export type Mapa = {
  /** Um grau de longitude é mais curto que um de latitude, e a diferença cresce longe do equador. */
  escalaX: number;
  /** Nas unidades de Forma, com o "x" já na escala. */
  area: { x: number; y: number; largura: number; altura: number };
  pontos: Ponto[];
  pessoa: { x: number; y: number } | null;
};

/** Largura dividida pela altura. */
export const PROPORCAO = 4 / 3;
/** Menor largura do mapa: 60 km. Menos do que isso não mostra nenhuma cidade vizinha. */
const LARGURA_MINIMA = 540;
/** Espaço livre em volta dos pontos, em parte da largura. O de cima cabe o nome da cidade. */
const BORDA = 0.16;
/** No celular o mapa tem cerca de 350 px, e um dedo precisa de 44 px. Pontos mais juntos que isso viram um só. */
const DISTANCIA_MINIMA = 48 / 350;

/** Enquadra as cidades e, se ela estiver perto, a pessoa. Roda no aparelho: a posição dela não vai para o servidor. */
export function montarMapa(cidades: readonly CidadeLocalizada[], posicao?: Posicao): Mapa {
  const perto = posicao && cidades.some((cidade) => distanciaEmKm(posicao, cidade) <= RAIO_KM) ? posicao : undefined;
  const latitudes = cidades.map(({ latitude }) => latitude);
  const escalaX = Math.cos((((Math.min(...latitudes) + Math.max(...latitudes)) / 2) * Math.PI) / 180);
  const projetar = ({ latitude, longitude }: Posicao) => ({ x: longitude * 1000 * escalaX, y: -latitude * 1000 });

  const todos = [...cidades, ...(perto ? [perto] : [])].map(projetar);
  const xs = todos.map(({ x }) => x);
  const ys = todos.map(({ y }) => y);
  const [oeste, leste, norte, sul] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const livre = 1 - 2 * BORDA;
  const largura = Math.max(LARGURA_MINIMA, (leste - oeste) / livre, (sul - norte) / (1 / PROPORCAO - 2 * BORDA));
  const altura = largura / PROPORCAO;
  const area = { x: (oeste + leste - largura) / 2, y: (norte + sul - altura) / 2, largura, altura };

  const naTela = (lugar: Posicao) => {
    const { x, y } = projetar(lugar);
    return { x: (x - area.x) / largura, y: (y - area.y) / altura };
  };
  return { escalaX, area, pontos: juntar(cidades, naTela), pessoa: perto ? naTela(perto) : null };
}

/** A cidade que vem primeiro, a mais próxima, dá o lugar do ponto. */
function juntar(cidades: readonly CidadeLocalizada[], naTela: (lugar: Posicao) => { x: number; y: number }): Ponto[] {
  const pontos: Ponto[] = [];
  for (const cidade of cidades) {
    const { x, y } = naTela(cidade);
    const vizinho = pontos.find((ponto) => Math.hypot(ponto.x - x, (ponto.y - y) / PROPORCAO) < DISTANCIA_MINIMA);
    if (vizinho) vizinho.cidades.push(cidade);
    else pontos.push({ x, y, total: 0, cidades: [cidade] });
  }
  // Uma promoção que vale em duas cidades do mesmo ponto conta uma vez.
  for (const ponto of pontos) ponto.total = new Set(ponto.cidades.flatMap(({ numeros }) => numeros)).size;
  return pontos;
}
