import { obterAutenticacao, conexoesDaEntrada } from "@/entrada/autenticacao";
import { buscarContexto } from "@/entrada/contexto";
import type { Contexto } from "./contexto";

/** Quem está pedindo, conforme o cookie. Confere no banco a cada pedido. */
export async function obterSessao(cabecalhos: Headers): Promise<Contexto | null> {
  const atual = await obterAutenticacao().api.getSession({ headers: cabecalhos });
  return atual && buscarContexto(conexoesDaEntrada(), atual.user.id);
}
