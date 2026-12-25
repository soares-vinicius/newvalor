"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { reenviarConvite } from "@/marcas/convite";
import { cadastrarMarca, mudarSituacao, type CampoDaMarca, type DadosDaMarca } from "@/marcas/marcas";

export type EstadoDoCadastro = {
  dados: DadosDaMarca;
  erros: Partial<Record<CampoDaMarca, string>>;
  aviso?: string;
};

const TEXTOS: Record<CampoDaMarca, Record<"invalido" | "repetido", string>> = {
  nome: { invalido: "Escreva o nome da marca, com até 120 letras.", repetido: "Já existe uma marca com este nome." },
  emailDoParceiro: {
    invalido: "Confira o e-mail. Exemplo: nome@marca.com.br",
    repetido: "Este e-mail já tem acesso. Use outro.",
  },
};

export async function cadastrar(_: EstadoDoCadastro, formulario: FormData): Promise<EstadoDoCadastro> {
  const contexto = await exigirPapel("admin");
  const dados = { nome: campo(formulario, "nome"), emailDoParceiro: campo(formulario, "emailDoParceiro") };
  const resultado = await cadastrarMarca(contexto, dados);
  if (!resultado.ok) {
    const erros = Object.entries(resultado.erros).map(([nome, motivo]) => [nome, TEXTOS[nome as CampoDaMarca][motivo]]);
    return { dados, erros: Object.fromEntries(erros) };
  }
  revalidatePath("/admin/marcas");
  return {
    dados: { nome: "", emailDoParceiro: "" },
    erros: {},
    aviso: resultado.conviteEnviado
      ? `Marca cadastrada. Convite enviado para ${dados.emailDoParceiro.trim()}.`
      : "Marca cadastrada, mas o convite não saiu. Use “Reenviar convite” na lista.",
  };
}

export type EstadoDaMarca = { texto: string; falhou: boolean } | null;

export async function agir(_: EstadoDaMarca, formulario: FormData): Promise<EstadoDaMarca> {
  const contexto = await exigirPapel("admin");
  const marcaId = campo(formulario, "marcaId");
  const acao = campo(formulario, "acao");
  if (acao === "convite") {
    return (await reenviarConvite(contexto, marcaId))
      ? { texto: "Convite reenviado.", falhou: false }
      : { texto: "O convite não saiu. Tente de novo.", falhou: true };
  }
  if (acao !== "inativar" && acao !== "reativar") return null;
  await mudarSituacao(contexto, marcaId, acao === "reativar");
  revalidatePath("/admin/marcas");
  return {
    texto: acao === "reativar" ? "Marca ativa de novo." : "Marca inativa: ofertas ocultas e Parceiro sem acesso.",
    falhou: false,
  };
}
