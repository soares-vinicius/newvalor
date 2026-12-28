import { lerCentavos } from "@/comum/formatar";
import type { Filtro } from "@/ofertas/buscar";
import type { Categoria } from "@/ofertas/categorias";
import { localizarCidades } from "@/ofertas/lugares";

export type Lida =
  | {
      assunto: "promocoes";
      filtro: Filtro;
      /** Falta saber quais cidades ficam perto da pessoa. */
      perto: boolean;
      /** Onde procurar se a palavra específica não achar nada: "pizza" vira Alimentação. */
      reserva?: Categoria;
    }
  | { assunto: "economia" | "cupons" | "ajuda" | "nada" };

/** Cidades e marcas que têm alguma promoção no ar. */
type Clube = { cidades: string[]; marcas: string[] };

/** O assunto inteiro da categoria. A pergunta vira a categoria. */
const GERAIS: Partial<Record<Categoria, string>> = {
  alimentacao: "alimentacao comer comida comidas restaurante restaurantes refeicao refeicoes",
  casa: "casa construcao",
  educacao: "educacao estudar estudo estudos",
  lazer: "lazer passear passeio passeios diversao divertir",
  mercado: "mercado mercados supermercado supermercados",
  moda: "moda roupa roupas vestir",
  saude: "saude",
  servicos: "servico servicos",
  viagens: "viagem viagens viajar",
};
/** Uma coisa dentro da categoria. Primeiro a busca tenta a palavra; a categoria fica de reserva. */
const ESPECIFICAS: Partial<Record<Categoria, string>> = {
  alimentacao: "almoco jantar lanche lanches pizza pizzas pizzaria hamburguer burger padaria pao cafe sorvete japonesa sushi churrasco bar",
  casa: "movel moveis decoracao sofa cama reforma tinta ferramenta ferramentas eletrodomestico eletrodomesticos geladeira",
  educacao: "curso cursos escola faculdade ingles livro livros livraria papelaria",
  lazer: "crianca criancas cinema filme filmes teatro show shows parque parques ingresso ingressos",
  mercado: "feira hortifruti",
  moda: "tenis sapato sapatos calcado calcados camisa camisas vestido vestidos",
  saude: "farmacia farmacias remedio remedios academia academias dentista medico oculos otica exame exames",
  servicos: "lavanderia oficina mecanico carro",
  viagens: "hotel hoteis pousada pousadas passagem passagens",
};
const porPalavra = (listas: typeof GERAIS) =>
  new Map(Object.entries(listas).flatMap(([categoria, palavras]) => palavras.split(" ").map((palavra) => [palavra, categoria as Categoria])));
const CATEGORIA_GERAL = porPalavra(GERAIS);
const CATEGORIA_ESPECIFICA = porPalavra(ESPECIFICAS);

/** Dizem que a pergunta é sobre promoções, mas não o que procurar. */
const DE_PROMOCAO = new Set("promocao promocoes oferta ofertas desconto descontos cupom cupons vale valem beneficio beneficios".split(" "));
const SEM_SENTIDO_PROPRIO = new Set(
  (
    "a o as os um uma uns umas algum alguma alguns algumas de do da dos das em no na nos nas por para pra pro com sem e ou que qual quais " +
    "quanto quanta onde quando como eu me mim meu minha meus minhas voce tem ter tenho ha existe existem esta estao e sao ser foi hoje agora " +
    "amanha semana fim mes dia quero queria preciso procuro procurar busco buscar achar acho encontrar encontro ver mostre mostra mostrar " +
    "posso pode podem consigo da dar usar uso gastar gastando pagar pagando comprar compra compras loja lojas lugar lugares cidade coisa " +
    "coisas algo opcao opcoes bom boa bons boas tipo mais menos muito ate valor preco oi ola bem tudo obrigado favor la ai aqui isso " +
    "ajuda ajude economizar levar leva acaba acabam termina terminam vence vencem indica indique recomenda sugere sugestao todo toda todos " +
    "todas mae pai filho filha filhos marido esposa amigo amiga esse essa este esta disponivel disponiveis validas valida clube nexo reais real perto proximo proxima"
  ).split(" "),
);

const ORDENS_PEDIDAS = [
  { ordem: "menor-preco", palavras: /\b(mais (barat|em conta)\w*|barat[oa]s?|menor(es)? precos?)\b/ },
  { ordem: "maior-desconto", palavras: /\b((maior|melhor)(es)?( (desconto|promoc|oferta|cupo)\w*)?|mais desconto)\b/ },
  { ordem: "novas", palavras: /\b(novidades?|recentes?|mais nov[ao]s?|promocoes novas|ofertas novas)\b/ },
] as const;

const PERTO =
  /\b((aqui |mais |bem )?(perto|proxim[oa]s?)( (de|a) (mim|casa|onde (eu )?(estou|moro))| daqui)?|(na|da) minha (regiao|cidade)|por aqui)\b/;

const VALOR = String.raw`(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)`;
/** Com "R$" ou "reais", o número já é dinheiro. */
const DINHEIRO = new RegExp(String.raw`(?:r\$\s*${VALOR}|${VALOR}\s*(?:reais|real|contos?|pilas?)\b)(?:\s*reais\b)?`);
/** Sem a moeda, só depois destas palavras, e nunca seguido de outra unidade. */
const SO_NUMERO = new RegExp(
  String.raw`\b(?:ate|no maximo|maximo de|menos (?:de|que|do que)|abaixo de|gastar|gastando)\s+${VALOR}(?![\d.,]*\s*(?:%|/|por cento|km|quilometros?|metros?|dias?|horas?|h\b|min|pessoas?|de (?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)))(?!\d)`,
);
/** O número é um mínimo ou o tamanho do desconto, e não quanto a pessoa quer pagar. */
const NAO_E_MAXIMO = /\b(acima de|mais de|mais que|a partir de|minimo de|descontos? de( ate)?)\s*$/;

/**
 * Lê a pergunta com regras fixas, sem serviço de IA: não tem custo, a resposta é sempre a mesma,
 * e nada do que a pessoa escreve sai do site.
 */
export function interpretar(pergunta: string, { cidades, marcas }: Clube): Lida {
  const palavras = pergunta.match(/[\p{L}\p{N}]+/gu) ?? [];
  const simples = palavras.map(simplificar);
  const texto = simples.join(" ");

  if (/\b(economizei|economizamos|economizou|minha economia)\b/.test(texto)) return { assunto: "economia" };
  if (/\bcomo\b.*\b(us[ao]r?|funciona|ger[ao]r?|peg[ao]r?|ativ[ao]r?|resgat[ao]r?)\b/.test(texto)) return { assunto: "ajuda" };
  if (/\bmeus? (cupo(m|ns)|codigos?)\b|\bcupo(m|ns) (ativ|gerad|abert)\w+/.test(texto)) return { assunto: "cupons" };

  // Cada parte entendida sai da lista; o que sobra é o que a pessoa procura.
  const usadas = new Set<number>();
  const usar = (inicio: number, quantas: number) => {
    for (let posicao = inicio; posicao < inicio + quantas; posicao++) usadas.add(posicao);
  };
  const filtro: Filtro = {};

  const preco = lerPreco(simplificar(pergunta));
  if (preco) filtro.precoMaximo = preco;

  const marca = acharNome(marcas, simples);
  if (marca) {
    filtro.marca = marca.nome;
    usar(marca.inicio, marca.quantas);
  }
  const cidade = acharNome(cidades, simples, usadas) ?? acharMunicipio(palavras, simples, usadas);
  if (cidade) {
    filtro.cidade = cidade.nome;
    usar(cidade.inicio, cidade.quantas);
  }
  const perto = !cidade && PERTO.test(texto);

  const ordem = ORDENS_PEDIDAS.find((pedida) => pedida.palavras.test(texto));
  if (ordem) filtro.ordem = ordem.ordem;
  const daOrdem = new Set(ordem?.palavras.exec(texto)?.[0].split(" "));

  let geral: Categoria | undefined;
  let reserva: Categoria | undefined;
  const procuradas: string[] = [];
  simples.forEach((escrita, posicao) => {
    const palavra = VERBOS.get(escrita)?.simples ?? escrita;
    if (usadas.has(posicao) || daOrdem.has(palavra) || /^r?\d+$/.test(palavra) || palavra.length < 2) return;
    if (DE_PROMOCAO.has(palavra) || SEM_SENTIDO_PROPRIO.has(palavra) || DE_LUGAR_OU_DINHEIRO.test(palavra)) return;
    // "Perto de casa" fala do lugar, não de móveis.
    if (palavra === "casa" && perto) return;
    const categoria = CATEGORIA_GERAL.get(palavra);
    if (categoria) {
      geral ??= categoria;
      return;
    }
    reserva ??= CATEGORIA_ESPECIFICA.get(palavra);
    procuradas.push(VERBOS.get(escrita)?.busca ?? semPlural(palavras[posicao]!.toLocaleLowerCase("pt-BR")));
  });
  if (geral) filtro.categoria = geral;
  if (procuradas.length > 0) filtro.busca = procuradas.join(" ");

  if (Object.keys(filtro).length === 0 && !perto) {
    if (!simples.some((palavra) => DE_PROMOCAO.has(palavra))) return { assunto: "nada" };
    filtro.ordem = "maior-desconto";
  }
  return { assunto: "promocoes", filtro, perto, ...(reserva && !geral && { reserva }) };
}

const DE_LUGAR_OU_DINHEIRO = /^(proxim[oa]s?|daqui|regiao|estou|moro|maximo|abaixo|acima|partir|minimo|contos?|pilas?|km|cento|gasto)$/;

const simplificar = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** A promoção diz "almoço", e a pessoa pergunta onde almoçar. */
const VERBOS = new Map([
  ["almocar", { simples: "almoco", busca: "almoço" }],
  ["lanchar", { simples: "lanche", busca: "lanche" }],
]);

const SO_NO_PLURAL = /^(óculos|ônibus|vírus|férias)$/;
/** "Luminárias" acha também "luminária": a busca procura o pedaço dentro do texto. "Tênis" e "inglês" não são plural. */
function semPlural(palavra: string): string {
  if (palavra.length < 5 || SO_NO_PLURAL.test(palavra)) return palavra;
  return palavra
    .replace(/[õã]es$/, "ão")
    .replace(/[eé]is$/, "el")
    .replace(/ais$/, "al")
    .replace(/([rz])es$/, "$1")
    .replace(/([aeoáéóíú])s$/, "$1");
}

function lerPreco(texto: string): number | null {
  const achado = DINHEIRO.exec(texto) ?? SO_NUMERO.exec(texto);
  if (!achado) return null;
  const antes = texto.slice(0, achado.index);
  const depois = texto.slice(achado.index + achado[0].length);
  if (NAO_E_MAXIMO.test(antes) || /^\s*de (desconto|economia)/.test(depois)) return null;
  return lerCentavos(achado[1] ?? achado[2] ?? "");
}

type Achado = { nome: string; inicio: number; quantas: number };

/** O nome mais comprido que aparece inteiro na pergunta. */
function acharNome(nomes: string[], simples: string[], usadas: ReadonlySet<number> = new Set()): Achado | undefined {
  const achados = nomes.flatMap((nome) => {
    const partes = simplificar(nome).match(/[a-z0-9]+/g) ?? [];
    const inicio = simples.findIndex((_, posicao) =>
      partes.every((parte, passo) => simples[posicao + passo] === parte && !usadas.has(posicao + passo)),
    );
    return partes.length > 0 && inicio >= 0 ? [{ nome, inicio, quantas: partes.length }] : [];
  });
  return achados.sort((a, b) => b.quantas - a.quantas)[0];
}

const MAIOR_NOME_DE_CIDADE = 6;

/** Cidade do Brasil sem promoção: só depois de "em" ou "perto de", porque muitas têm nome de palavra comum. */
function acharMunicipio(palavras: string[], simples: string[], usadas: ReadonlySet<number>): Achado | undefined {
  for (let anterior = 0; anterior < simples.length - 1; anterior++) {
    if (simples[anterior] !== "em" && !(simples[anterior] === "de" && simples[anterior - 1] === "perto")) continue;
    const inicio = anterior + 1;
    if (usadas.has(inicio) || CATEGORIA_GERAL.has(simples[inicio]!) || CATEGORIA_ESPECIFICA.has(simples[inicio]!)) continue;
    for (let quantas = Math.min(MAIOR_NOME_DE_CIDADE, simples.length - inicio); quantas > 0; quantas--) {
      const nome = palavras.slice(inicio, inicio + quantas).join(" ");
      if (localizarCidades([nome]).length > 0) return { nome: comMaiusculas(nome), inicio, quantas };
    }
  }
}

const comMaiusculas = (nome: string) =>
  nome
    .toLocaleLowerCase("pt-BR")
    .replace(/\p{L}+/gu, (palavra) => (/^(d[aeo]s?|e)$/.test(palavra) ? palavra : palavra[0]!.toLocaleUpperCase("pt-BR") + palavra.slice(1)));
