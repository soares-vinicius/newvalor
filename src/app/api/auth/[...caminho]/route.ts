import { pedirSempre } from "@/assistente/continuar";
import { obterAutenticacao } from "@/entrada/autenticacao";

/**
 * Só o que o assistente de IA precisa. As rotas de entrada da biblioteca ficam fechadas,
 * porque contornariam o bloqueio de tentativas, que é nosso.
 */
const ABERTAS = new Set(["GET oauth2/authorize", "POST oauth2/token", "GET jwks"]);

async function atender(pedido: Request, { params }: { params: Promise<{ caminho: string[] }> }): Promise<Response> {
  const { caminho } = await params;
  if (!ABERTAS.has(`${pedido.method} ${caminho.join("/")}`)) return new Response(null, { status: 404 });
  return obterAutenticacao().handler(pedido.method === "GET" ? pedirSempre(pedido) : pedido);
}

export { atender as GET, atender as POST };
