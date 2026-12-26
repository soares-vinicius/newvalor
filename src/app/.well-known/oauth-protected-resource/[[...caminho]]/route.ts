import { emissor, enderecoDoMcp, PERMISSOES } from "@/assistente/enderecos";
import { NOME_PRODUTO } from "@/config/produto";

export const dynamic = "force-dynamic";

/** Diz ao assistente onde pedir autorização. */
export function GET(): Response {
  return Response.json({
    resource: enderecoDoMcp(),
    resource_name: NOME_PRODUTO,
    authorization_servers: [emissor()],
    scopes_supported: PERMISSOES.map(({ valor }) => valor),
    bearer_methods_supported: ["header"],
  });
}
