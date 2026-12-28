"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ERRO_DO_CPF } from "@/colaboradores/cpf";
import { campo } from "@/comum/formulario";
import { entrarPeloConvite, pedirPeloConvite, type DadosDoConvite, type ResultadoDoConvite } from "@/entrada/convite";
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

const ERROS: Partial<Record<ResultadoDoConvite, string>> = {
  codigo_invalido: "O código não confere ou já venceu. Confira os 6 números ou peça outro.",
  bloqueado: "Foram muitas tentativas. Espere 15 minutos e tente de novo.",
  convite_invalido: "Este convite não vale mais. Peça outro a quem convidou você.",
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
    return { etapa: "dados", dados, adulto, erros: {}, erro: "O convite é só para maiores de 18 anos. Marque a confirmação para seguir." };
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
