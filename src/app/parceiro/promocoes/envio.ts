import { campo } from "@/comum/formulario";
import type { MudancaDaImagem } from "@/ofertas/imagem";
import type { ResultadoDoEnvio } from "@/ofertas/ofertas";
import { LIMITES, type CamposDaOferta, type ErrosDaOferta, type Motivo } from "@/ofertas/validar";

export type EstadoDaPromocao = {
  campos: CamposDaOferta;
  lojas: string[];
  erros: Partial<Record<keyof ErrosDaOferta, string>>;
  falha?: string;
  /** Muda a cada envio, para a tela remontar os campos com o que foi digitado. */
  tentativa: number;
};

const ate = (maximo: number) => ({ invalido: `Use até ${maximo} letras.` });
const TEXTOS: Record<keyof ErrosDaOferta, Partial<Record<Motivo, string>>> = {
  titulo: { invalido: "Escreva o nome da promoção, com até 120 letras." },
  descricao: ate(LIMITES.descricao),
  naoValePara: ate(LIMITES.naoValePara),
  precoInicial: { invalido: "Confira o valor, ou deixe vazio. Exemplo: 29,90" },
  categoria: { invalido: "Escolha uma categoria." },
  tipo: {
    invalido: "Escolha o tipo de oferta.",
    so_com_cupom: "Cashback só funciona com o cupom do clube, porque o caixa informa o valor da compra.",
  },
  desconto: { invalido: "Use um número inteiro de 1 a 100." },
  descontoEmReais: { invalido: "Digite o valor do desconto. Exemplo: 20,00" },
  leve: { invalido: "Use um número inteiro de 2 a 99." },
  pague: { invalido: "Use um número inteiro, a partir de 1.", nao_menor: "Precisa ser menor do que a pessoa leva." },
  beneficio: { invalido: `Diga o que a pessoa ganha, com até ${LIMITES.beneficio} letras.` },
  cashback: { invalido: "Use um número inteiro de 1 a 100." },
  validade: { invalido: "Escolha até que dia a promoção vale.", passado: "Este dia já passou. Escolha hoje ou depois." },
  forma: { invalido: "Escolha como a pessoa usa. Depois da aprovação, isso não muda." },
  codigoPromocional: { invalido: "Use de 3 a 30 letras, números, ponto ou traço, sem espaço." },
  limiteTotal: {
    invalido: "Use um número inteiro de 1 a 1.000.000, sem ponto.",
    abaixo_dos_gerados: "As pessoas já pegaram mais do que isso. Use um número maior.",
  },
  limitePorPessoa: {
    invalido: "Use um número inteiro, a partir de 1.",
    acima_do_total: "Não pode ser maior que o total de cupons.",
  },
  lojas: { invalido: "Escolha pelo menos uma loja." },
  imagem: { invalido: "Não foi possível usar esta imagem. Escolha outra." },
  imagemDescricao: ate(LIMITES.imagemDescricao),
  etiquetas: { invalido: `Use até ${LIMITES.etiquetas} etiquetas, cada uma com até ${LIMITES.etiqueta} letras.` },
  publica: {},
  tituloBusca: ate(LIMITES.tituloBusca),
  descricaoBusca: ate(LIMITES.descricaoBusca),
};

type Enviada = { ofertaId: string; campos: CamposDaOferta; lojas: string[]; imagem: MudancaDaImagem };

/** O que veio do formulário de promoção, igual para o Parceiro e para a equipe. */
export async function lerPromocao(formulario: FormData): Promise<Enviada> {
  const nomes = Object.keys(TEXTOS).filter((nome) => nome !== "lojas" && nome !== "imagem");
  return {
    ofertaId: campo(formulario, "ofertaId"),
    campos: Object.fromEntries(nomes.map((nome) => [nome, campo(formulario, nome)])) as CamposDaOferta,
    lojas: formulario.getAll("lojas").filter((valor) => typeof valor === "string"),
    imagem: await lerImagem(formulario),
  };
}

/** Devolve o formulário com o que foi digitado e o motivo de não ter gravado. */
export function comErros(
  anterior: EstadoDaPromocao,
  { campos, lojas }: Enviada,
  resultado: Exclude<ResultadoDoEnvio, { ok: true }>,
  indisponivel: string,
): EstadoDaPromocao {
  const estado = { campos, lojas, tentativa: anterior.tentativa + 1 };
  if ("indisponivel" in resultado) return { ...estado, erros: {}, falha: indisponivel };
  const erros = Object.entries(resultado.erros).map(([nome, motivo]) => [nome, TEXTOS[nome as keyof ErrosDaOferta][motivo]]);
  return { ...estado, erros: Object.fromEntries(erros) };
}

async function lerImagem(formulario: FormData): Promise<MudancaDaImagem> {
  if (campo(formulario, "semImagem")) return "apagar";
  const arquivo = formulario.get("imagem");
  return arquivo instanceof File ? Buffer.from(await arquivo.arrayBuffer()) : "manter";
}
