"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { exigirPessoaDeEmpresa } from "@/acesso/exigir";
import { permitidas } from "@/assistente/permissoes";
import { campo } from "@/comum/formulario";
import { obterAutenticacao } from "@/entrada/autenticacao";

export async function decidir(dados: FormData): Promise<void> {
  const contexto = await exigirPessoaDeEmpresa();
  const pedido = campo(dados, "pedido");
  const permissoes = permitidas(contexto.papel, new URLSearchParams(pedido).get("scope"));
  const aceitou = campo(dados, "decisao") === "autorizar" && permissoes.length > 0;
  // A biblioteca confere a assinatura do pedido e devolve o endereço do assistente.
  const { url } = await obterAutenticacao().api.oauth2Consent({
    body: {
      accept: aceitou,
      oauth_query: pedido,
      ...(aceitou && { scope: permissoes.map(({ valor }) => valor).join(" ") }),
    },
    headers: await headers(),
  });
  redirect(url);
}
