"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { PEDIDOS_POR_PESSOA, pedirLoja, retirarPedido, type DadosDoPedido } from "@/pedidos/pedidos";

export type EstadoDoPedido = { dados: DadosDoPedido; erros: Partial<DadosDoPedido>; aviso?: string };

const ERROS: DadosDoPedido = {
  nome: "Escreva o nome da loja, com até 120 letras.",
  cidade: "Não encontramos esta cidade. Escreva o nome completo, sem o estado.",
};
const AVISOS = {
  novo: "Pedido feito. Se a loja entrar no clube, ela aparece marcada aqui embaixo.",
  repetido: "Você já pediu esta loja. O pedido continua valendo.",
  no_clube: "Esta loja já está no clube. Veja as promoções dela aqui embaixo.",
};

export async function pedir(_: EstadoDoPedido, formulario: FormData): Promise<EstadoDoPedido> {
  const contexto = await exigirPapel("colaborador");
  const dados = { nome: campo(formulario, "nome"), cidade: campo(formulario, "cidade") };
  const resultado = await pedirLoja(contexto, dados);
  if (!resultado.ok) {
    if ("limite" in resultado) {
      return { dados, erros: { nome: `Você já tem ${PEDIDOS_POR_PESSOA} pedidos. Retire um para pedir outra loja.` } };
    }
    const { nome, cidade } = resultado.erros;
    return { dados, erros: { ...(nome && { nome: ERROS.nome }), ...(cidade && { cidade: ERROS.cidade }) } };
  }
  revalidatePath("/clube/pedir-loja");
  // A cidade fica no campo: quem pede outra loja costuma querer no mesmo lugar.
  return { dados: { nome: "", cidade: dados.cidade }, erros: {}, aviso: AVISOS[resultado.situacao] };
}

export async function retirar(formulario: FormData): Promise<void> {
  const contexto = await exigirPapel("colaborador");
  await retirarPedido(contexto, campo(formulario, "pedidoId"));
  revalidatePath("/clube/pedir-loja");
}
