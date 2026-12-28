import { variavel } from "@/config/ambiente";

export type Provedor = { emissor: string; autorizar: string; token: string; chaves: string; autenticacao: "basic" | "post" };

const LIMITE = 5000;
const VALIDADE = 10 * 60 * 1000;
const lembrados = new Map<string, { provedor: Provedor; ate: number }>();

/** Só https. No computador de quem desenvolve, http também, para os testes. */
function enderecoSeguro(valor: unknown): string | null {
  if (typeof valor !== "string" || !URL.canParse(valor)) return null;
  const { protocol, username, password } = new URL(valor);
  const local = protocol === "http:" && new URL(variavel("SITE_URL")).protocol === "http:";
  return (protocol === "https:" || local) && !username && !password ? valor : null;
}

const semBarra = (endereco: string) => endereco.replace(/\/$/, "");

/**
 * Lê o documento padrão do OpenID Connect e confere se ele é mesmo deste emissor.
 * O endereço "common" da Microsoft não passa: ele aceita contas de qualquer empresa. Null se não respondeu ou não confere.
 */
export async function descobrir(digitado: string): Promise<Provedor | null> {
  const emissor = enderecoSeguro(digitado);
  if (!emissor || /[?#]/.test(emissor)) return null;
  const lembrado = lembrados.get(emissor);
  if (lembrado && lembrado.ate > Date.now()) return lembrado.provedor;
  let documento: Record<string, unknown>;
  try {
    const resposta = await fetch(`${semBarra(emissor)}/.well-known/openid-configuration`, {
      redirect: "error",
      signal: AbortSignal.timeout(LIMITE),
    });
    if (!resposta.ok) return null;
    documento = (await resposta.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
  const autorizar = enderecoSeguro(documento?.authorization_endpoint);
  const token = enderecoSeguro(documento?.token_endpoint);
  const chaves = enderecoSeguro(documento?.jwks_uri);
  const doDocumento = documento?.issuer;
  if (!autorizar || !token || !chaves || typeof doDocumento !== "string" || semBarra(doDocumento) !== semBarra(emissor)) return null;
  const metodos = documento.token_endpoint_auth_methods_supported;
  // Sem a lista, o padrão manda usar "basic".
  const autenticacao = Array.isArray(metodos) && !metodos.includes("client_secret_basic") ? "post" : "basic";
  const provedor: Provedor = { emissor: doDocumento, autorizar, token, chaves, autenticacao };
  lembrados.set(emissor, { provedor, ate: Date.now() + VALIDADE });
  return provedor;
}
