import { formatarCentavos, formatarData } from "@/comum/formatar";
import { nomeDaCategoria } from "./categorias";
import type { ConteudoDaOferta } from "./ofertas";
import { descreverVantagem } from "./vantagem";

const numero = new Intl.NumberFormat("pt-BR");
const ouVazio = (texto: string | null) => texto || "vazio";

/** Como cada dado aparece para a equipe. A forma de uso não está aqui porque não muda depois da aprovação. */
const DADOS: { nome: string; ler: (oferta: ConteudoDaOferta) => string }[] = [
  { nome: "Nome", ler: ({ titulo }) => titulo },
  { nome: "Descrição", ler: ({ descricao }) => ouVazio(descricao) },
  { nome: "Não vale para", ler: ({ naoValePara }) => ouVazio(naoValePara) },
  { nome: "A partir de", ler: ({ precoInicialCentavos: preco }) => (preco ? formatarCentavos(preco) : "vazio") },
  { nome: "Categoria", ler: ({ categoria }) => nomeDaCategoria(categoria) },
  { nome: "Vantagem", ler: descreverVantagem },
  { nome: "Validade", ler: ({ fim }) => formatarData(fim) },
  { nome: "Código promocional", ler: ({ codigoPromocional }) => ouVazio(codigoPromocional) },
  { nome: "Total de cupons", ler: ({ limiteTotal }) => numero.format(limiteTotal) },
  { nome: "Cupons por pessoa", ler: ({ limitePorPessoa }) => numero.format(limitePorPessoa) },
  { nome: "Descrição da imagem", ler: ({ imagemDescricao }) => ouVazio(imagemDescricao) },
  { nome: "Etiquetas", ler: ({ etiquetas }) => ouVazio(etiquetas.join(", ")) },
  { nome: "Página aberta a todos", ler: ({ publica }) => (publica ? "sim" : "não") },
  { nome: "Título para buscadores", ler: ({ tituloBusca }) => ouVazio(tituloBusca) },
  { nome: "Descrição para buscadores", ler: ({ descricaoBusca }) => ouVazio(descricaoBusca) },
  { nome: "Lojas", ler: ({ lojas }) => lojas.join("; ") },
];

export type Mudanca = { nome: string; antes: string };

/** O que muda na promoção do ar. A equipe já vê o valor novo no resumo, então aqui basta o antigo. */
export function listarMudancas(antes: ConteudoDaOferta, depois: ConteudoDaOferta): Mudanca[] {
  const mudancas = DADOS.filter(({ ler }) => ler(antes) !== ler(depois)).map(({ nome, ler }) => ({ nome, antes: ler(antes) }));
  if (antes.imagemId !== depois.imagemId) mudancas.push({ nome: "Imagem", antes: antes.imagemId ? "outra imagem" : "sem imagem" });
  return mudancas;
}
