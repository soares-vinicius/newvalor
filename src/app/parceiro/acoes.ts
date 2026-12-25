"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { cadastrarLoja, trocarCodigo, type DadosDaLoja } from "@/lojas/lojas";

export type EstadoDaLoja = {
  dados: DadosDaLoja;
  erros: Partial<Record<keyof DadosDaLoja, string>>;
  criada?: { nome: string; codigo: string };
};

const TEXTOS = {
  nome: {
    invalido: "Escreva o nome da loja, com até 120 letras.",
    repetido: "Você já cadastrou esta loja nesta cidade.",
  },
  cidade: { invalido: "Escreva a cidade da loja.", repetido: "Confira a cidade." },
} as const;

export async function cadastrar(_: EstadoDaLoja, formulario: FormData): Promise<EstadoDaLoja> {
  const contexto = await exigirPapel("parceiro");
  const dados = { nome: campo(formulario, "nome"), cidade: campo(formulario, "cidade") };
  const resultado = await cadastrarLoja(contexto, dados);
  if (!resultado.ok) {
    const { nome, cidade } = resultado.erros;
    return {
      dados,
      erros: { ...(nome && { nome: TEXTOS.nome[nome] }), ...(cidade && { cidade: TEXTOS.cidade[cidade] }) },
    };
  }
  revalidatePath("/parceiro");
  // A cidade fica no campo: é comum cadastrar várias lojas da mesma cidade em sequência.
  return {
    dados: { nome: "", cidade: dados.cidade },
    erros: {},
    criada: { nome: dados.nome.trim(), codigo: resultado.codigo },
  };
}

export type EstadoDoCodigo = { codigo: string | null } | null;

export async function novoCodigo(_: EstadoDoCodigo, formulario: FormData): Promise<EstadoDoCodigo> {
  const contexto = await exigirPapel("parceiro");
  return { codigo: await trocarCodigo(contexto, campo(formulario, "lojaId")) };
}
