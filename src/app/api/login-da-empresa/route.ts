import type { NextRequest } from "next/server";
import { continuarAutorizacao } from "@/assistente/continuar";
import { variavel } from "@/config/ambiente";
import { COOKIE_DO_LOGIN, terminarLogin } from "@/login-da-empresa/entrar";

/** Volta do login da empresa. Não usa rota(): a pessoa ainda não entrou, e nada do banco sai na resposta. */
export async function GET(pedido: NextRequest): Promise<Response> {
  const fim = await terminarLogin(pedido.nextUrl.searchParams, pedido.cookies.get(COOKIE_DO_LOGIN)?.value, pedido.headers);
  const caminho = fim.ok ? (continuarAutorizacao(fim.autorizacao) ?? "/inicio") : `/entrar?empresa=${fim.motivo}`;
  const cabecalhos = new Headers({
    Location: new URL(caminho, variavel("SITE_URL")).href,
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer", // o endereço desta página traz o código
  });
  // Cada tentativa vale uma vez.
  cabecalhos.append("Set-Cookie", `${COOKIE_DO_LOGIN}=; Path=/api/login-da-empresa; Max-Age=0; HttpOnly; SameSite=Lax`);
  if (fim.ok) for (const cookie of fim.cookies) cabecalhos.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers: cabecalhos });
}
