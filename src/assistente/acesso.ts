import { OAuthError, OAuthErrorCode, type AuthInfo } from "@modelcontextprotocol/server";
import { verifyBearerToken } from "better-auth/oauth2";
import type { ContextoDeEmpresa } from "@/acesso/contexto";
import { conexoesDaEntrada, obterAutenticacao } from "@/entrada/autenticacao";
import { buscarContexto } from "@/entrada/contexto";
import { emissor, enderecoDoMcp } from "./enderecos";

const recusar = () => new OAuthError(OAuthErrorCode.InvalidToken, "Acesso vencido ou invalido. Autorize de novo.");

/** Confere assinatura, validade e destino do acesso e lê no banco quem é a pessoa agora. */
export async function conferirAcesso(token: string): Promise<AuthInfo> {
  const autenticacao = obterAutenticacao();
  const dados = await verifyBearerToken(token, {
    verifyOptions: { audience: enderecoDoMcp(), issuer: emissor() },
    jwksFetch: () => autenticacao.api.getJwks(),
  }).catch((erro: unknown) => {
    // Falha nossa, como o banco fora do ar, não pode parecer acesso vencido.
    if (erro instanceof Error && "statusCode" in erro && Number(erro.statusCode) < 500) throw recusar();
    throw erro;
  });
  // "Sair", o desligamento e a troca de e-mail apagam a sessão em que a pessoa autorizou, e o acesso cai junto.
  const { rowCount } = await conexoesDaEntrada().query(
    "SELECT 1 FROM sessao WHERE id::text = $1 AND usuario_id::text = $2 AND expira_em > now()",
    [dados.sid ?? null, dados.sub ?? null],
  );
  if (!rowCount) throw recusar();
  const contexto = dados.sub ? await buscarContexto(conexoesDaEntrada(), dados.sub) : null;
  // Desligamento, suspensão da empresa e troca de papel valem na hora.
  if (contexto?.papel !== "rh" && !(contexto?.papel === "colaborador" && contexto.termosAceitos)) throw recusar();
  return {
    token,
    clientId: String(dados.azp ?? dados.client_id ?? ""),
    scopes: String(dados.scope ?? "").split(" "),
    expiresAt: dados.exp,
    resource: new URL(enderecoDoMcp()),
    extra: { contexto },
  };
}

export const contextoDoAcesso = (acesso?: AuthInfo) => acesso?.extra?.contexto as ContextoDeEmpresa;
