import type { NextRequest } from "next/server";
import type { Contexto } from "./contexto";

/** Até a entrada por código existir (VT-03), ninguém tem sessão e toda rota responde 401. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function obterSessao(pedido: NextRequest): Promise<Contexto | null> {
  return null;
}
