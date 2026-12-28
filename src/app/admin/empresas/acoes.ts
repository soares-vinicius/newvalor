"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { entradaPorSenha } from "@/config/entrada";
import { criarLinkDeAcesso } from "@/equipe/link";
import { cadastrarEmpresa, type CampoDaEmpresa, type DadosDaEmpresa, type ErrosDaEmpresa } from "@/empresas/cadastrar-empresa";
import { emailDoConvite, reenviarConvite } from "@/empresas/convite";
import { editarEmpresa, mudarSituacaoDaEmpresa } from "@/empresas/editar-empresa";

export type EstadoDoCadastro = {
  dados: DadosDaEmpresa;
  erros: Partial<Record<CampoDaEmpresa, string>>;
  aviso?: string;
  /** Para criar a senha. Só no site que não envia e-mail. */
  link?: string | null;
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
  preco: { invalido: "Confira o valor. Exemplo: 4,00", repetido: "Este valor já existe." },
};

const lerDados = (formulario: FormData): DadosDaEmpresa => ({
  nome: campo(formulario, "nome"),
  cnpj: campo(formulario, "cnpj"),
  emailDoRh: campo(formulario, "emailDoRh"),
  preco: campo(formulario, "preco"),
});

const emTexto = (erros: ErrosDaEmpresa): EstadoDoCadastro["erros"] =>
  Object.fromEntries(Object.entries(erros).map(([nome, motivo]) => [nome, TEXTOS[nome as CampoDaEmpresa][motivo]]));

export async function cadastrar(_: EstadoDoCadastro, formulario: FormData): Promise<EstadoDoCadastro> {
  const contexto = await exigirPapel("admin");
  const dados = lerDados(formulario);
  const resultado = await cadastrarEmpresa(contexto, dados);
  if (!resultado.ok) return { dados, erros: emTexto(resultado.erros) };
  revalidatePath("/admin/empresas");
  const link = await criarLinkDeAcesso(contexto, dados.emailDoRh);
  return {
    link,
    dados: { nome: "", cnpj: "", emailDoRh: "", preco: "" },
    erros: {},
    aviso: link
      ? "Empresa cadastrada."
      : resultado.conviteEnviado
      ? `Empresa cadastrada. Convite enviado para ${dados.emailDoRh.trim()}.`
      : "Empresa cadastrada, mas o convite não saiu. Use “Reenviar convite” na lista.",
  };
}

export async function editar(_: EstadoDoCadastro, formulario: FormData): Promise<EstadoDoCadastro> {
  const contexto = await exigirPapel("admin");
  const dados = lerDados(formulario);
  const resultado = await editarEmpresa(contexto, campo(formulario, "empresaId"), dados);
  if (!resultado.ok) {
    if ("inexistente" in resultado) return { dados, erros: {}, aviso: "Esta empresa não existe mais. Volte para a lista." };
    return { dados, erros: emTexto(resultado.erros) };
  }
  revalidatePath("/admin/empresas", "layout");
  if (resultado.conviteEnviado === undefined) return { dados, erros: {}, aviso: "Mudanças salvas." };
  const link = await criarLinkDeAcesso(contexto, dados.emailDoRh);
  return {
    link,
    dados,
    erros: {},
    aviso: link
      ? "Mudanças salvas, e o RH anterior já saiu."
      : resultado.conviteEnviado
      ? `Mudanças salvas. Convite enviado para ${dados.emailDoRh.trim()}, e o RH anterior já saiu.`
      : "Mudanças salvas, e o RH anterior já saiu, mas o convite não foi enviado. Use “Reenviar convite” na lista.",
  };
}

export type EstadoDaEmpresa = { texto: string; falhou: boolean; link?: string | null } | null;

export async function agir(_: EstadoDaEmpresa, formulario: FormData): Promise<EstadoDaEmpresa> {
  const contexto = await exigirPapel("admin");
  const empresaId = campo(formulario, "empresaId");
  const acao = campo(formulario, "acao");
  if (acao === "convite" && entradaPorSenha()) {
    const email = await emailDoConvite(contexto, empresaId);
    const link = email && (await criarLinkDeAcesso(contexto, email));
    return link ? { texto: "Link novo criado. O anterior não vale mais.", falhou: false, link } : { texto: "O link não foi criado. Tente de novo.", falhou: true };
  }
  if (acao === "convite") {
    return (await reenviarConvite(contexto, empresaId))
      ? { texto: "Convite reenviado.", falhou: false }
      : { texto: "O convite não saiu. Tente de novo.", falhou: true };
  }
  if (acao !== "suspender" && acao !== "reativar") return null;
  await mudarSituacaoDaEmpresa(contexto, empresaId, acao === "reativar");
  revalidatePath("/admin/empresas");
  return {
    texto: acao === "reativar" ? "Empresa ativa de novo." : "Empresa suspensa: RH e funcionários sem acesso.",
    falhou: false,
  };
}
