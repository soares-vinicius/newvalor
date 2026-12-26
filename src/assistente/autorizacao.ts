import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { oauthProvider } from "@better-auth/oauth-provider";
import { jwt } from "better-auth/plugins";
import { enderecoDoMcp, PERMISSOES } from "./enderecos";

/**
 * Parte da biblioteca de entrada que autoriza assistentes de IA (OAuth 2.1).
 * O acesso vale 1 hora, só para o endereço do MCP, e não se renova sozinho.
 */
export function autorizacaoDoAssistente() {
  const mcp = enderecoDoMcp();
  return [
    jwt({ disableSettingJwtHeader: true }),
    oauthProvider({
      loginPage: "/entrar",
      consentPage: "/autorizar",
      scopes: PERMISSOES.map(({ valor }) => valor),
      grantTypes: ["authorization_code"],
      resources: [mcp],
      clientRegistrationDefaultResources: [mcp],
    }),
    // O assistente se identifica por um documento no próprio site. Não há cadastro aberto.
    cimd({ metadataProfile: "mcp-2026-07-28", fetchClientMetadataResource }),
  ] as const;
}
