import { NextResponse, type NextRequest } from "next/server";
import type { PoolClient } from "pg";
import { comContexto } from "@/banco/conexao";
import { VISITANTE, type Contexto, type Papel, type Visitante } from "./contexto";
import { obterSessao } from "./sessao";

type Pedido<Parametros> = {
  banco: PoolClient;
  contexto: Contexto | Visitante;
  parametros: Parametros;
  pedido: NextRequest;
};

const recusar = (status: number, erro: string) => NextResponse.json({ erro }, { status });

/**
 * Toda rota passa por aqui: confere a sessão e o papel e só entrega o banco já preso à empresa.
 * Com "visitante" na lista, quem não entrou também é atendido, mas o banco só mostra o que é público.
 * Um objeto vira JSON; um arquivo vem pronto, como Response.
 * Devolver null vira 404, igual para "não existe" e "é de outra empresa".
 */
export function rota<Parametros>(
  papeis: readonly (Papel | Visitante["papel"])[],
  responder: (pedido: Pedido<Parametros>) => Promise<object | null>,
) {
  return async (pedido: NextRequest, { params }: { params: Promise<Parametros> }) => {
    const contexto = (await obterSessao(pedido.headers)) ?? (papeis.includes("visitante") ? VISITANTE : null);
    if (!contexto) return recusar(401, "Entre para continuar.");
    if (!papeis.includes(contexto.papel)) return recusar(403, "Você não tem acesso a esta área.");

    if (contexto.papel === "colaborador" && !contexto.termosAceitos) {
      return recusar(403, "Leia e aceite os termos para continuar.");
    }

    const parametros = await params;
    if (Object.values(parametros as object).some((valor) => String(valor).includes("\0"))) {
      return recusar(404, "Não encontramos o que você pediu.");
    }
    const dados = await comContexto(contexto, (banco) => responder({ banco, contexto, parametros, pedido }));
    if (dados instanceof Response) return dados;
    return dados ? NextResponse.json(dados) : recusar(404, "Não encontramos o que você pediu.");
  };
}
