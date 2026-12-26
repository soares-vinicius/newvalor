import { obterAutenticacao } from "@/entrada/autenticacao";

export const dynamic = "force-dynamic";

/** Diz ao assistente como pedir autorização. */
export async function GET(): Promise<Response> {
  return Response.json(await obterAutenticacao().api.getOAuthServerConfig());
}
