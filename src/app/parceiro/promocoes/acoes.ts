"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import type { MudancaDaImagem } from "@/ofertas/imagem";
import { descartarEdicao, editarOferta, enviarOferta, pausarOferta, retomarOferta } from "@/ofertas/ofertas";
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
  categoria: { invalido: "Escolha uma categoria." },
  desconto: { invalido: "Use um número inteiro de 1 a 100." },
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

export async function enviar(anterior: EstadoDaPromocao, formulario: FormData): Promise<EstadoDaPromocao> {
  const contexto = await exigirPapel("parceiro");
  const nomes = Object.keys(TEXTOS).filter((nome) => nome !== "lojas" && nome !== "imagem");
  const campos = Object.fromEntries(nomes.map((nome) => [nome, campo(formulario, nome)])) as CamposDaOferta;
  const lojas = formulario.getAll("lojas").filter((valor) => typeof valor === "string");
  const imagem = await lerImagem(formulario);
  const ofertaId = campo(formulario, "ofertaId");
  const resultado = ofertaId
    ? await editarOferta(contexto, ofertaId, campos, lojas, imagem)
    : await enviarOferta(contexto, campos, lojas, imagem);
  if (!resultado.ok) {
    const estado = { campos, lojas, tentativa: anterior.tentativa + 1 };
    if ("indisponivel" in resultado) {
      return { ...estado, erros: {}, falha: "Esta promoção não pode mais ser editada. Volte para a lista e confira." };
    }
    const erros = Object.entries(resultado.erros).map(([nome, motivo]) => [nome, TEXTOS[nome as keyof ErrosDaOferta][motivo]]);
    return { ...estado, erros: Object.fromEntries(erros) };
  }
  revalidatePath("/parceiro/promocoes");
  redirect("/parceiro/promocoes");
}

async function lerImagem(formulario: FormData): Promise<MudancaDaImagem> {
  if (campo(formulario, "semImagem")) return "apagar";
  const arquivo = formulario.get("imagem");
  return arquivo instanceof File ? Buffer.from(await arquivo.arrayBuffer()) : "manter";
}

export type EstadoDoBotao = { texto: string; falhou: boolean } | null;
export type AcaoNaPromocao = "pausar" | "retomar" | "descartar";

const FEITO: Record<AcaoNaPromocao, string> = {
  pausar: "Pausada. Cupons já gerados continuam valendo.",
  retomar: "A promoção voltou a aparecer.",
  descartar: "Mudança descartada.",
};

export async function mudarSituacao(_: EstadoDoBotao, formulario: FormData): Promise<EstadoDoBotao> {
  const contexto = await exigirPapel("parceiro");
  const ofertaId = campo(formulario, "ofertaId");
  const pedida = campo(formulario, "acao");
  const acao: AcaoNaPromocao = pedida === "pausar" || pedida === "descartar" ? pedida : "retomar";
  const executar = { pausar: pausarOferta, retomar: retomarOferta, descartar: descartarEdicao }[acao];
  const mudou = await executar(contexto, ofertaId);
  revalidatePath("/parceiro/promocoes");
  if (!mudou) return { texto: "Nada mudou. Confira a situação da promoção.", falhou: true };
  return { texto: FEITO[acao], falhou: false };
}
