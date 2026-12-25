"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { enviarOferta, pausarOferta, reenviarOferta, retomarOferta } from "@/ofertas/ofertas";
import type { CamposDaOferta, ErrosDaOferta, Motivo } from "@/ofertas/validar";

export type EstadoDaPromocao = {
  campos: CamposDaOferta;
  lojas: string[];
  erros: Partial<Record<keyof ErrosDaOferta, string>>;
  falha?: string;
  /** Muda a cada envio, para a tela remontar os campos com o que foi digitado. */
  tentativa: number;
};

const TEXTOS: Record<keyof ErrosDaOferta, Partial<Record<Motivo, string>>> = {
  titulo: { invalido: "Escreva o nome da promoção, com até 120 letras." },
  categoria: { invalido: "Escolha uma categoria." },
  desconto: { invalido: "Use um número inteiro de 1 a 100." },
  validade: { invalido: "Escolha até que dia a promoção vale.", passado: "Este dia já passou. Escolha hoje ou depois." },
  limiteTotal: { invalido: "Use um número inteiro de 1 a 1.000.000, sem ponto." },
  limitePorPessoa: {
    invalido: "Use um número inteiro, a partir de 1.",
    acima_do_total: "Não pode ser maior que o total de cupons.",
  },
  lojas: { invalido: "Escolha pelo menos uma loja." },
};

export async function enviar(anterior: EstadoDaPromocao, formulario: FormData): Promise<EstadoDaPromocao> {
  const contexto = await exigirPapel("parceiro");
  const campos: CamposDaOferta = {
    titulo: campo(formulario, "titulo"),
    categoria: campo(formulario, "categoria"),
    desconto: campo(formulario, "desconto"),
    validade: campo(formulario, "validade"),
    limiteTotal: campo(formulario, "limiteTotal"),
    limitePorPessoa: campo(formulario, "limitePorPessoa"),
  };
  const lojas = formulario.getAll("lojas").filter((valor) => typeof valor === "string");
  const ofertaId = campo(formulario, "ofertaId");
  const resultado = ofertaId
    ? await reenviarOferta(contexto, ofertaId, campos, lojas)
    : await enviarOferta(contexto, campos, lojas);
  if (!resultado.ok) {
    const estado = { campos, lojas, tentativa: anterior.tentativa + 1 };
    if ("indisponivel" in resultado) {
      return { ...estado, erros: {}, falha: "Esta promoção já foi enviada. Volte para a lista e confira." };
    }
    const erros = Object.entries(resultado.erros).map(([nome, motivo]) => [nome, TEXTOS[nome as keyof ErrosDaOferta][motivo]]);
    return { ...estado, erros: Object.fromEntries(erros) };
  }
  revalidatePath("/parceiro/promocoes");
  redirect("/parceiro/promocoes");
}

export type EstadoDaPausa = { texto: string; falhou: boolean } | null;

export async function pausarOuRetomar(_: EstadoDaPausa, formulario: FormData): Promise<EstadoDaPausa> {
  const contexto = await exigirPapel("parceiro");
  const ofertaId = campo(formulario, "ofertaId");
  const pausar = campo(formulario, "acao") === "pausar";
  const mudou = await (pausar ? pausarOferta : retomarOferta)(contexto, ofertaId);
  revalidatePath("/parceiro/promocoes");
  if (!mudou) return { texto: "Nada mudou. Confira a situação da promoção.", falhou: true };
  return {
    texto: pausar ? "Pausada. Cupons já gerados continuam valendo." : "A promoção voltou a aparecer.",
    falhou: false,
  };
}
