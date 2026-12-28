"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { entradaPorSenha } from "@/config/entrada";
import { criarLinkDeAcesso } from "@/equipe/link";
import { emailDoConvite, reenviarConvite } from "@/marcas/convite";
import { editarLoja } from "@/lojas/equipe";
import type { DadosDaLoja } from "@/lojas/lojas";
import {
  cadastrarMarca,
  editarMarca,
  mudarSituacao,
  type CampoDaMarca,
  type DadosDaMarca,
  type ErrosDaMarca,
} from "@/marcas/marcas";

export type EstadoDoCadastro = {
  dados: DadosDaMarca;
  erros: Partial<Record<CampoDaMarca, string>>;
  aviso?: string;
  /** Para criar a senha. Só no site que não envia e-mail. */
  link?: string | null;
};

const TEXTOS: Record<CampoDaMarca, Record<"invalido" | "repetido", string>> = {
  nome: { invalido: "Escreva o nome da marca, com até 120 letras.", repetido: "Já existe uma marca com este nome." },
  cnpj: { invalido: "O CNPJ não é válido. Confira os 14 caracteres.", repetido: "Já existe uma marca com este CNPJ." },
  emailDoParceiro: {
    invalido: "Confira o e-mail. Exemplo: nome@marca.com.br",
    repetido: "Este e-mail já tem acesso. Use outro.",
  },
};

const lerDados = (formulario: FormData): DadosDaMarca => ({
  nome: campo(formulario, "nome"),
  cnpj: campo(formulario, "cnpj"),
  emailDoParceiro: campo(formulario, "emailDoParceiro"),
});

const emTexto = (erros: ErrosDaMarca): EstadoDoCadastro["erros"] =>
  Object.fromEntries(Object.entries(erros).map(([nome, motivo]) => [nome, TEXTOS[nome as CampoDaMarca][motivo]]));

export async function cadastrar(_: EstadoDoCadastro, formulario: FormData): Promise<EstadoDoCadastro> {
  const contexto = await exigirPapel("admin");
  const dados = lerDados(formulario);
  const resultado = await cadastrarMarca(contexto, dados);
  if (!resultado.ok) return { dados, erros: emTexto(resultado.erros) };
  revalidatePath("/admin/marcas");
  const link = await criarLinkDeAcesso(contexto, dados.emailDoParceiro);
  return {
    link,
    dados: { nome: "", cnpj: "", emailDoParceiro: "" },
    erros: {},
    aviso: link
      ? "Marca cadastrada."
      : resultado.conviteEnviado
      ? `Marca cadastrada. Convite enviado para ${dados.emailDoParceiro.trim()}.`
      : "Marca cadastrada, mas o convite não saiu. Use “Reenviar convite” na lista.",
  };
}

export async function editar(_: EstadoDoCadastro, formulario: FormData): Promise<EstadoDoCadastro> {
  const contexto = await exigirPapel("admin");
  const dados = lerDados(formulario);
  const resultado = await editarMarca(contexto, campo(formulario, "marcaId"), dados);
  if (!resultado.ok) {
    if ("inexistente" in resultado) return { dados, erros: {}, aviso: "Esta marca não existe mais. Volte para a lista." };
    return { dados, erros: emTexto(resultado.erros) };
  }
  revalidatePath("/admin/marcas", "layout");
  if (resultado.conviteEnviado === undefined) return { dados, erros: {}, aviso: "Mudanças salvas." };
  const link = await criarLinkDeAcesso(contexto, dados.emailDoParceiro);
  return {
    link,
    dados,
    erros: {},
    aviso: link
      ? "Mudanças salvas, e o Parceiro anterior já saiu."
      : resultado.conviteEnviado
      ? `Mudanças salvas. Convite enviado para ${dados.emailDoParceiro.trim()}, e o Parceiro anterior já saiu.`
      : "Mudanças salvas, e o Parceiro anterior já saiu, mas o convite não foi enviado. Use “Reenviar convite” na lista.",
  };
}

export type EstadoDaLoja = { dados: DadosDaLoja; erros: Partial<Record<keyof DadosDaLoja, string>>; aviso?: string };

const TEXTOS_DA_LOJA: Record<keyof DadosDaLoja, Record<"invalido" | "repetido", string>> = {
  nome: { invalido: "Escreva o nome da loja, com até 120 letras.", repetido: "A marca já tem uma loja com este nome nesta cidade." },
  cidade: { invalido: "Escreva a cidade.", repetido: "A marca já tem uma loja com este nome nesta cidade." },
};

export async function salvarLoja(_: EstadoDaLoja, formulario: FormData): Promise<EstadoDaLoja> {
  const contexto = await exigirPapel("admin");
  const dados = { nome: campo(formulario, "nome"), cidade: campo(formulario, "cidade") };
  const resultado = await editarLoja(contexto, campo(formulario, "marcaId"), campo(formulario, "lojaId"), dados);
  if (!resultado.ok) {
    if ("inexistente" in resultado) return { dados, erros: {}, aviso: "Esta loja não existe mais. Volte para a marca." };
    const erros = Object.entries(resultado.erros).map(([nome, motivo]) => [
      nome,
      TEXTOS_DA_LOJA[nome as keyof DadosDaLoja][motivo],
    ]);
    return { dados, erros: Object.fromEntries(erros) };
  }
  revalidatePath("/admin/marcas", "layout");
  return { dados, erros: {}, aviso: "Mudanças salvas." };
}

export type EstadoDaMarca = { texto: string; falhou: boolean; link?: string | null } | null;

export async function agir(_: EstadoDaMarca, formulario: FormData): Promise<EstadoDaMarca> {
  const contexto = await exigirPapel("admin");
  const marcaId = campo(formulario, "marcaId");
  const acao = campo(formulario, "acao");
  if (acao === "convite" && entradaPorSenha()) {
    const email = await emailDoConvite(contexto, marcaId);
    const link = email && (await criarLinkDeAcesso(contexto, email));
    return link ? { texto: "Link novo criado. O anterior não vale mais.", falhou: false, link } : { texto: "O link não foi criado. Tente de novo.", falhou: true };
  }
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
