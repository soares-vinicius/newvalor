import { createHash, randomBytes } from "node:crypto";
import { validateAuthorizationCode, validateToken } from "better-auth/oauth2";
import { normalizarEmail } from "@/comum/email";
import { variavel } from "@/config/ambiente";
import { emDemonstracao } from "@/config/demonstracao";
import { abrirSessao, conexoesDaEntrada } from "@/entrada/autenticacao";
import { abrir, fechar } from "./cifra";
import { descobrir, type Provedor } from "./provedor";

export const COOKIE_DO_LOGIN = "login_da_empresa";
export const enderecoDeRetorno = (): string => new URL("/api/login-da-empresa", variavel("SITE_URL")).href;

const MINUTOS = 10;
const ASSINATURAS = ["RS256", "RS384", "RS512", "PS256", "PS384", "PS512", "ES256", "ES384", "ES512", "EdDSA"];
const GOOGLE = "https://accounts.google.com";
/** O navegador recusa cookie com mais de 4 KB. */
const MAIOR_PEDIDO = 1800;

type Login = { empresaId: string; emissor: string; cliente: string; segredo: Buffer; obrigatorio: boolean };

/** O login ligado para o domínio deste e-mail, cadastrado ou não. */
export async function loginDoEmail(email: string): Promise<Login | null> {
  if (emDemonstracao()) return null;
  const { rows } = await conexoesDaEntrada().query<Login>(
    `SELECT empresa_id AS "empresaId", emissor, cliente, segredo_cifrado AS segredo, obrigatorio FROM login_do_email($1)`,
    [email],
  );
  return rows[0] ?? null;
}

/** O que precisa voltar igual do login da empresa. Vai cifrado em um cookie, que só este navegador tem. */
type Espera = { email: string; estado: string; nonce: string; verificador: string; autorizacao: string; ate: number };

type Comeco =
  | { ok: true; destino: string; cookie: string; opcoes: { httpOnly: true; secure: boolean; sameSite: "lax"; path: string; maxAge: number } }
  | { ok: false; motivo: "email_invalido" | "sem_login" | "fora_do_ar" };

/** Monta o endereço da página de login da empresa. */
export async function comecarLogin(emailDigitado: string, autorizacao: string): Promise<Comeco> {
  const email = normalizarEmail(emailDigitado);
  if (!email) return { ok: false, motivo: "email_invalido" };
  const login = await loginDoEmail(email);
  if (!login) return { ok: false, motivo: "sem_login" };
  const provedor = await descobrir(login.emissor);
  if (!provedor) return { ok: false, motivo: "fora_do_ar" };

  const sortear = () => randomBytes(32).toString("base64url");
  const espera: Espera = {
    email,
    estado: sortear(),
    nonce: sortear(),
    verificador: sortear(),
    // Pedido de assistente grande demais fica de fora: a pessoa entra, e o assistente pede de novo.
    autorizacao: autorizacao.length <= MAIOR_PEDIDO ? autorizacao : "",
    ate: Date.now() + MINUTOS * 60_000,
  };
  const destino = new URL(provedor.autorizar);
  for (const [nome, valor] of Object.entries({
    response_type: "code",
    client_id: login.cliente,
    redirect_uri: enderecoDeRetorno(),
    scope: "openid email",
    state: espera.estado,
    nonce: espera.nonce,
    code_challenge: createHash("sha256").update(espera.verificador).digest("base64url"),
    code_challenge_method: "S256",
    login_hint: email,
  })) {
    destino.searchParams.set(nome, valor);
  }
  return {
    ok: true,
    destino: destino.href,
    cookie: fechar("espera", JSON.stringify(espera)).toString("base64url"),
    opcoes: {
      httpOnly: true,
      secure: new URL(variavel("SITE_URL")).protocol === "https:",
      sameSite: "lax", // a volta vem de outro site
      path: "/api/login-da-empresa",
      maxAge: MINUTOS * 60,
    },
  };
}

type Fim = { ok: true; cookies: string[]; autorizacao: string } | { ok: false; motivo: "nao-concluido" | "sem-cadastro" };

/** Confere a resposta da empresa e abre a sessão. Nada do que veio dela fica guardado. */
export async function terminarLogin(volta: URLSearchParams, cookie: string | undefined, cabecalhos: Headers): Promise<Fim> {
  const naoConcluido: Fim = { ok: false, motivo: "nao-concluido" };
  const aberto = cookie ? abrir("espera", Buffer.from(cookie, "base64url")) : null;
  const espera = aberto ? (JSON.parse(aberto) as Espera) : null;
  const codigo = volta.get("code");
  if (!espera || espera.ate < Date.now() || !codigo || volta.get("state") !== espera.estado) return naoConcluido;
  // Lê de novo: a equipe pode ter desligado o login nesse meio-tempo.
  const login = await loginDoEmail(espera.email);
  const provedor = login && (await descobrir(login.emissor));
  if (!login || !provedor) return naoConcluido;
  const quem = volta.get("iss");
  if (quem !== null && quem !== provedor.emissor) return naoConcluido;

  const email = await emailConfirmado(login, provedor, codigo, espera);
  if (!email) return naoConcluido;
  const { rows } = await conexoesDaEntrada().query<{ pode: boolean }>("SELECT pode_entrar_pelo_login($1, $2) AS pode", [
    login.empresaId,
    email,
  ]);
  if (!rows[0]!.pode) return { ok: false, motivo: "sem-cadastro" };
  return { ok: true, cookies: await abrirSessao(email, cabecalhos), autorizacao: espera.autorizacao };
}

async function emailConfirmado(login: Login, provedor: Provedor, codigo: string, espera: Espera): Promise<string | null> {
  const segredo = abrir(login.empresaId, login.segredo);
  if (!segredo) {
    console.error("Falha no login da empresa: o segredo guardado não abre. Ele precisa ser digitado de novo.");
    return null;
  }
  try {
    const { idToken } = await validateAuthorizationCode({
      code: codigo,
      codeVerifier: espera.verificador,
      redirectURI: enderecoDeRetorno(),
      options: { clientId: login.cliente, clientSecret: segredo },
      authentication: provedor.autenticacao,
      tokenEndpoint: provedor.token,
    });
    if (!idToken) return null;
    const { payload } = await validateToken<Record<string, unknown>>(idToken, provedor.chaves, {
      audience: login.cliente,
      // O Google assina das duas formas.
      issuer: provedor.emissor === GOOGLE ? [GOOGLE, "accounts.google.com"] : provedor.emissor,
      algorithms: ASSINATURAS,
      requiredClaims: ["exp", "iat", "sub", "nonce"],
      clockTolerance: 60,
    });
    if (payload.nonce !== espera.nonce) return null;
    if (payload.azp !== undefined && payload.azp !== login.cliente) return null;
    return emailDoToken(payload, provedor.emissor);
  } catch (erro) {
    // Só o nome: a mensagem pode trazer dados da pessoa.
    console.error("Falha no login da empresa:", erro instanceof Error ? erro.name : "erro");
    return null;
  }
}

/** O e-mail do token, ou null se quem responde por ele diz que não é confirmado. */
export function emailDoToken(dados: Record<string, unknown>, emissor: string): string | null {
  const email = typeof dados.email === "string" ? normalizarEmail(dados.email) : null;
  if (!email) return null;
  // Em alguns serviços, o valor vem como texto ou número. xms_edov é da Microsoft: diz se o domínio é da empresa.
  const negado = (valor: unknown) => valor !== undefined && ![true, 1, "1", "true"].includes(valor as string);
  if (negado(dados.email_verified) || negado(dados.xms_edov)) return null;
  // Qualquer pessoa cria conta no Google com o e-mail da empresa. Só "hd" prova que a conta é da empresa.
  if (emissor === GOOGLE && dados.hd !== email.split("@")[1]) return null;
  return email;
}
