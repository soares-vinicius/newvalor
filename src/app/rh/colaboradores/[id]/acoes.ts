"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { ERRO_DO_CPF } from "@/colaboradores/cpf";
import { desligarColaborador, reativarColaborador, refazerEntradaPorConvite } from "@/colaboradores/desligar";
import { conferirCpf, corrigirCpf } from "@/colaboradores/ficha";
import { corrigirEmail } from "@/colaboradores/importar";
import { campo } from "@/comum/formulario";
import { validarPerfilDaPessoa } from "@/perfil/para-o-rh";

const NAO_ENCONTRADA = "Esta pessoa não está mais na lista ou já foi desligada.";

export type EstadoDoEmail = { email: string; erro?: string; aviso?: string };

export async function mudarEmail(id: string, _: EstadoDoEmail, formulario: FormData): Promise<EstadoDoEmail> {
  const contexto = await exigirPapel("rh");
  const email = campo(formulario, "email");
  const resultado = await corrigirEmail(contexto, String(id), email);
  if (!resultado) return { email, erro: NAO_ENCONTRADA };
  if (!resultado.ok) return { email, erro: resultado.erro };
  revalidatePath("/rh/colaboradores/[id]", "page");
  const avisos = {
    atualizada: "E-mail corrigido.",
    a_confirmar: "Pedido enviado. O e-mail só muda depois que a pessoa entrar com o atual e confirmar.",
    igual: "Vale o e-mail atual. Nenhuma troca está em aberto.",
  };
  return { email: "", aviso: avisos[resultado.situacao] };
}

/** `diferente` libera a correção com o mesmo número, que continua só no campo da tela. */
export type EstadoDoCpf = { cpf: string; erro?: string; aviso?: string; diferente?: boolean };

export async function validarCpf(id: string, _: EstadoDoCpf, formulario: FormData): Promise<EstadoDoCpf> {
  const contexto = await exigirPapel("rh");
  const cpf = campo(formulario, "cpf");
  if (campo(formulario, "acao") === "corrigir") {
    const resultado = await corrigirCpf(contexto, String(id), cpf);
    if (resultado === "corrigido") {
      revalidatePath("/rh/colaboradores/[id]", "page"); // os dados do perfil dizem se o CPF é igual ao do cadastro
      return { cpf: "", aviso: "CPF corrigido no cadastro." };
    }
    const erros = {
      invalido: ERRO_DO_CPF,
      de_outra_pessoa: "Este CPF já é de outra pessoa da sua lista. Confira o número.",
      nao_encontrada: NAO_ENCONTRADA,
    };
    return { cpf, erro: erros[resultado] };
  }
  switch (await conferirCpf(contexto, String(id), cpf)) {
    case "confere":
      return { cpf: "", aviso: "O CPF confere com o cadastro." };
    case "diferente":
      return { cpf, erro: "Este CPF é diferente do que está no cadastro.", diferente: true };
    case "invalido":
      return { cpf, erro: ERRO_DO_CPF };
    case "nao_encontrada":
      return { cpf, erro: NAO_ENCONTRADA };
  }
}

export type EstadoDaValidacao = { erro?: string };

export async function validarPerfil(id: string, lido: string): Promise<EstadoDaValidacao> {
  const validou = await validarPerfilDaPessoa(await exigirPapel("rh"), String(id), String(lido));
  revalidatePath("/rh/colaboradores/[id]", "page");
  return validou ? {} : { erro: "A pessoa mudou os dados enquanto você lia. Confira de novo." };
}

export async function refazerEntrada(id: string, _: EstadoDaValidacao, formulario: FormData): Promise<EstadoDaValidacao> {
  const contexto = await exigirPapel("rh");
  if (campo(formulario, "certeza") !== "sim") return { erro: "Marque a caixa para confirmar." };
  const refez = await refazerEntradaPorConvite(contexto, String(id));
  revalidatePath("/rh/colaboradores/[id]", "page");
  return refez ? {} : { erro: NAO_ENCONTRADA };
}

export async function desligarDaFicha(id: string): Promise<boolean> {
  const desligou = await desligarColaborador(await exigirPapel("rh"), String(id));
  revalidatePath("/rh/colaboradores/[id]", "page");
  return desligou;
}

export async function reativarDaFicha(id: string): Promise<boolean> {
  const reativou = await reativarColaborador(await exigirPapel("rh"), String(id));
  revalidatePath("/rh/colaboradores/[id]", "page");
  return reativou;
}
