"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ERRO_DO_CPF } from "@/colaboradores/cpf";
import { ERROS_DA_SENHA } from "@/app/senha";
import { campo } from "@/comum/formulario";
import { entrarPeloConvite, pedirPeloConvite, type DadosDoConvite, type ResultadoDoConvite } from "@/entrada/convite";
import { criarSenhaDeFamiliar, criarSenhaPeloConvite } from "@/entrada/senha";
import { entrarComoFamiliar, pedirComoFamiliar } from "@/entrada/familiar";

export type EstadoDoConvite = {
  etapa: "dados" | "codigo";
  dados: DadosDoConvite;
  /** Só o convite de familiar pergunta. */
  adulto?: boolean;
  erros: Partial<Record<keyof DadosDoConvite, string>>;
  erro?: string;
  aviso?: string;
};

const CONVITE_INVALIDO = "Este convite não vale mais. Peça outro a quem convidou você.";
const MENORES = "O convite é só para maiores de 18 anos. Marque a confirmação para seguir.";

const ERROS: Partial<Record<ResultadoDoConvite, string>> = {
  codigo_invalido: "O código não confere ou já venceu. Confira os 6 números ou peça outro.",
  bloqueado: "Foram muitas tentativas. Espere 15 minutos e tente de novo.",
  convite_invalido: CONVITE_INVALIDO,
};

/** Para quem o RH cadastrou sem e-mail. */
export async function avancar(convite: string, anterior: EstadoDoConvite, formulario: FormData): Promise<EstadoDoConvite> {
  return conduzir({ pedir: pedirPeloConvite, entrar: entrarPeloConvite }, convite, anterior, formulario);
}

/** Para quem um funcionário convidou. */
export async function avancarFamiliar(convite: string, anterior: EstadoDoConvite, formulario: FormData): Promise<EstadoDoConvite> {
  const adulto = campo(formulario, "adulto") === "sim";
  if (!adulto) {
    const dados = { cpf: campo(formulario, "cpf"), email: campo(formulario, "email") };
    return { etapa: "dados", dados, adulto, erros: {}, erro: MENORES };
  }
  return { ...(await conduzir({ pedir: pedirComoFamiliar, entrar: entrarComoFamiliar }, convite, anterior, formulario)), adulto };
}

type Portas = { pedir: typeof pedirPeloConvite; entrar: typeof entrarPeloConvite };

async function conduzir(portas: Portas, convite: string, anterior: EstadoDoConvite, formulario: FormData): Promise<EstadoDoConvite> {
  const dados = { cpf: campo(formulario, "cpf"), email: campo(formulario, "email") };
  const acao = campo(formulario, "acao");
  if (acao === "corrigir") return { etapa: "dados", dados, erros: {} };

  if (acao === "entrar") {
    const pedido = { ...dados, codigo: campo(formulario, "codigo") };
    const { resultado } = await portas.entrar(String(convite), pedido, await headers());
    if (resultado === "ok") redirect("/inicio");
    return { etapa: "codigo", dados, erros: {}, erro: ERROS[resultado] };
  }

  const resultado = await portas.pedir(String(convite), dados);
  if (resultado === "cpf_invalido") return { etapa: "dados", dados, erros: { cpf: ERRO_DO_CPF } };
  if (resultado === "email_invalido") {
    return { etapa: "dados", dados, erros: { email: "Confira o e-mail. Exemplo: nome@provedor.com.br" } };
  }
  if (resultado !== "ok") return { etapa: anterior.etapa, dados, erros: {}, erro: ERROS[resultado] };
  return {
    etapa: "codigo",
    dados,
    erros: {},
    aviso: acao === "reenviar" ? "Pedido feito. Use sempre o código mais recente." : undefined,
  };
}

type CamposDoPrimeiroAcesso = Record<"documento" | "email" | "senha" | "repetida", string>;
export type EstadoDoPrimeiroAcesso = {
  dados: CamposDoPrimeiroAcesso;
  adulto?: boolean;
  erros: Partial<CamposDoPrimeiroAcesso>;
  erro?: string;
};

/** Primeiro acesso no site que não envia e-mail. */
export async function criarSenha(convite: string, _: EstadoDoPrimeiroAcesso, formulario: FormData): Promise<EstadoDoPrimeiroAcesso> {
  return primeiroAcesso(criarSenhaPeloConvite, convite, formulario);
}

export async function criarSenhaComoFamiliar(
  convite: string,
  _: EstadoDoPrimeiroAcesso,
  formulario: FormData,
): Promise<EstadoDoPrimeiroAcesso> {
  const adulto = campo(formulario, "adulto") === "sim";
  if (!adulto) return { dados: semSenha(formulario), adulto, erros: {}, erro: MENORES };
  return { ...(await primeiroAcesso(criarSenhaDeFamiliar, convite, formulario)), adulto };
}

/** A senha nunca volta para a tela. */
const semSenha = (formulario: FormData): CamposDoPrimeiroAcesso => ({
  documento: campo(formulario, "documento"),
  email: campo(formulario, "email"),
  senha: "",
  repetida: "",
});

async function primeiroAcesso(
  criar: typeof criarSenhaPeloConvite,
  convite: string,
  formulario: FormData,
): Promise<EstadoDoPrimeiroAcesso> {
  const dados = semSenha(formulario);
  const pedido = { ...dados, senha: campo(formulario, "senha"), repetida: campo(formulario, "repetida") };
  const { resultado } = await criar(String(convite), pedido, await headers());
  switch (resultado) {
    case "ok":
      redirect("/inicio");
    case "documento_invalido":
      return { dados, erros: { documento: "Confira o número. O CPF tem só números, até 11." } };
    case "email_invalido":
      return { dados, erros: { email: "Confira o e-mail. Exemplo: nome@provedor.com.br" } };
    case "nao_confere":
      return { dados, erros: {}, erro: "Não foi possível criar o acesso com estes dados. Confira o número e o e-mail. Se você já criou uma senha, entre com ela." };
    case "bloqueado":
    case "convite_invalido":
      return { dados, erros: {}, erro: ERROS[resultado] };
    default:
      return { dados, erros: ERROS_DA_SENHA[resultado] };
  }
}
