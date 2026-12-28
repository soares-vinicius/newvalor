import type { ContextoColaborador } from "@/acesso/contexto";
import { listarCupons, listarUsos } from "@/cupons/cupons";
import { buscarOfertas, type Filtro, type OfertaNoCatalogo } from "@/ofertas/buscar";
import type { Lugar } from "@/ofertas/distancia";
import { localizarCidades } from "@/ofertas/lugares";
import { interpretar } from "./interpretar";

export const TAMANHO_DA_PERGUNTA = 200;
/** Quantas promoções cabem na resposta. O resto fica na lista. */
const NA_RESPOSTA = 4;
const QUALQUER_PRECO = 2_147_483_647;

export type Achadas = { filtro: Filtro; ofertas: OfertaNoCatalogo[]; total: number };
export type Resposta =
  | ({
      tipo: "promocoes";
      /** Atendem ao resto do pedido, mas a marca não informa o preço. Zero quando a pessoa não falou de preço. */
      semPreco: number;
      /** Só quando nada foi encontrado: o mais parecido que tem resultado. */
      parecidas: Achadas | null;
    } & Achadas)
  /** Falta a pessoa dizer onde está. A posição é comparada com estes lugares no aparelho dela. */
  | { tipo: "local"; lugares: Lugar[] }
  | { tipo: "economia"; total: number }
  | { tipo: "cupons"; total: number }
  | { tipo: "ajuda" | "nada" };

/** Só consulta: não gera cupom, não altera nada e não guarda a pergunta. "perto" são as cidades que o aparelho achou. */
export async function responder(contexto: ContextoColaborador, pergunta: string, perto: string[] = []): Promise<Resposta> {
  const { cidades, marcas } = await buscarOfertas(contexto, {}, { limite: 0 });
  const lida = interpretar(pergunta.slice(0, TAMANHO_DA_PERGUNTA), { cidades, marcas });
  if (lida.assunto === "economia") return { tipo: "economia", total: (await listarUsos(contexto)).total };
  if (lida.assunto === "cupons") return { tipo: "cupons", total: (await listarCupons(contexto)).length };
  if (lida.assunto !== "promocoes") return { tipo: lida.assunto };
  if (lida.perto && perto.length === 0) return { tipo: "local", lugares: localizarCidades(cidades) };

  const procurar = async (pedido: Filtro): Promise<Achadas> => {
    const { filtro, ofertas, total } = await buscarOfertas(contexto, pedido, { limite: NA_RESPOSTA });
    return { filtro, ofertas, total };
  };
  const pedido: Filtro = lida.perto ? { ...lida.filtro, perto } : lida.filtro;
  const achadas = await procurar(pedido);

  let parecidas: Achadas | null = null;
  if (achadas.total === 0) {
    for (const tentativa of afrouxar(pedido, lida.reserva)) {
      const outras = await procurar(tentativa);
      if (outras.total === 0) continue;
      parecidas = outras;
      break;
    }
  }
  return { tipo: "promocoes", ...achadas, semPreco: await contarSemPreco(contexto, pedido), parecidas };
}

/** Do mais parecido com o pedido para o menos. */
function afrouxar(pedido: Filtro, reserva?: string): Filtro[] {
  const daCategoria: Filtro | null = reserva ? { ...pedido, busca: undefined, categoria: reserva } : null;
  const temLugar = pedido.cidade || pedido.perto;
  return [pedido, daCategoria].flatMap((filtro, posicao) => {
    if (!filtro) return [];
    return [
      ...(posicao > 0 ? [filtro] : []),
      ...(filtro.precoMaximo ? [{ ...filtro, precoMaximo: undefined }] : []),
      ...(temLugar ? [{ ...filtro, cidade: undefined, perto: undefined }] : []),
    ];
  });
}

async function contarSemPreco(contexto: ContextoColaborador, pedido: Filtro): Promise<number> {
  if (!pedido.precoMaximo) return 0;
  const [todas, comPreco] = await Promise.all(
    [undefined, QUALQUER_PRECO].map((precoMaximo) => buscarOfertas(contexto, { ...pedido, precoMaximo }, { limite: 0 })),
  );
  return todas!.total - comPreco!.total;
}
