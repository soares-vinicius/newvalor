"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ERRO_DO_CPF } from "@/colaboradores/cpf";
import { campo } from "@/comum/formulario";
import { entrarPeloConvite, pedirPeloConvite, type DadosDoConvite, type ResultadoDoConvite } from "@/entrada/convite";

export type EstadoDoConvite = {
  etapa: "dados" | "codigo";
  dados: DadosDoConvite;
  erros: Partial<Record<keyof DadosDoConvite, string>>;
  erro?: string;
  aviso?: string;
};

const ERROS: Partial<Record<ResultadoDoConvite, string>> = {
  codigo_invalido: "O código não confere ou já venceu. Confira os 6 números ou peça outro.",
  bloqueado: "Foram muitas tentativas. Espere 15 minutos e tente de novo.",
  convite_invalido: "Este convite não vale mais. Peça o novo ao RH.",
};

export async function avancar(convite: string, anterior: EstadoDoConvite, formulario: FormData): Promise<EstadoDoConvite> {
  const dados = { cpf: campo(formulario, "cpf"), email: campo(formulario, "email") };
  const acao = campo(formulario, "acao");
  if (acao === "corrigir") return { etapa: "dados", dados, erros: {} };

  if (acao === "entrar") {
    const pedido = { ...dados, codigo: campo(formulario, "codigo") };
    const { resultado } = await entrarPeloConvite(String(convite), pedido, await headers());
    if (resultado === "ok") redirect("/inicio");
    return { etapa: "codigo", dados, erros: {}, erro: ERROS[resultado] };
  }

  const resultado = await pedirPeloConvite(String(convite), dados);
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
