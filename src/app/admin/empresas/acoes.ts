"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { cadastrarEmpresa, type CampoDaEmpresa, type DadosDaEmpresa } from "@/empresas/cadastrar-empresa";
import { reenviarConvite } from "@/empresas/convite";

export type EstadoDoCadastro = {
  dados: DadosDaEmpresa;
  erros: Partial<Record<CampoDaEmpresa, string>>;
  aviso?: string;
};

const TEXTOS: Record<CampoDaEmpresa, Record<"invalido" | "repetido", string>> = {
  nome: { invalido: "Escreva o nome da empresa, com até 120 letras.", repetido: "Este nome já existe." },
  cnpj: {
    invalido: "O CNPJ não é válido. Confira os 14 caracteres.",
    repetido: "Já existe uma empresa com este CNPJ.",
  },
  emailDoRh: {
    invalido: "Confira o e-mail. Exemplo: nome@empresa.com.br",
    repetido: "Este e-mail já tem acesso. Use outro.",
  },
};

const campo = (dados: FormData, nome: string) => {
  const valor = dados.get(nome);
  return typeof valor === "string" ? valor : "";
};

export async function cadastrar(_: EstadoDoCadastro, formulario: FormData): Promise<EstadoDoCadastro> {
  const contexto = await exigirPapel("admin");
  const dados = {
    nome: campo(formulario, "nome"),
    cnpj: campo(formulario, "cnpj"),
    emailDoRh: campo(formulario, "emailDoRh"),
  };
  const resultado = await cadastrarEmpresa(contexto, dados);
  if (!resultado.ok) {
    const erros = Object.entries(resultado.erros).map(([nome, motivo]) => [nome, TEXTOS[nome as CampoDaEmpresa][motivo]]);
    return { dados, erros: Object.fromEntries(erros) };
  }
  revalidatePath("/admin/empresas");
  return {
    dados: { nome: "", cnpj: "", emailDoRh: "" },
    erros: {},
    aviso: resultado.conviteEnviado
      ? `Empresa cadastrada. Convite enviado para ${dados.emailDoRh.trim()}.`
      : "Empresa cadastrada, mas o convite não saiu. Use “Reenviar convite” na lista.",
  };
}

export type EstadoDoConvite = { texto: string; falhou: boolean } | null;

export async function reenviar(_: EstadoDoConvite, formulario: FormData): Promise<EstadoDoConvite> {
  const contexto = await exigirPapel("admin");
  return (await reenviarConvite(contexto, campo(formulario, "empresaId")))
    ? { texto: "Convite reenviado.", falhou: false }
    : { texto: "O convite não saiu. Tente de novo.", falhou: true };
}
