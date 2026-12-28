import { APIError } from "better-auth/api";
import { normalizarEmail } from "@/comum/email";
import { loginDoEmail } from "@/login-da-empresa/entrar";
import { conexoesDaEntrada, hmac, obterAutenticacao } from "./autenticacao";

export type Resultado = "ok" | "email_invalido" | "codigo_invalido" | "bloqueado";
export type ResultadoDoPedido = Resultado | "use_o_login_da_empresa";

/** Conta a tentativa antes de conferir. False: passou do limite de 5 em 15 minutos. */
export async function reservar(uso: "codigo-errado" | "codigo-pedido", email: string): Promise<boolean> {
  const { rows } = await conexoesDaEntrada().query<{ pode: boolean }>("SELECT reservar_tentativa($1) AS pode", [
    hmac(uso, email),
  ]);
  return rows[0]?.pode === true;
}

export async function limparTentativas(email: string): Promise<void> {
  await conexoesDaEntrada().query("SELECT limpar_tentativas($1), limpar_tentativas($2)", [
    hmac("codigo-errado", email),
    hmac("codigo-pedido", email),
  ]);
}

/** Responde igual para e-mail que existe e que não existe. */
export async function pedirCodigo(emailDigitado: string, cabecalhos: Headers): Promise<ResultadoDoPedido> {
  const email = normalizarEmail(emailDigitado);
  if (!email) return "email_invalido";
  if ((await loginDoEmail(email))?.obrigatorio) return "use_o_login_da_empresa";
  // Mesmo limite dos erros: evita encher a caixa de entrada de alguém.
  if (!(await reservar("codigo-pedido", email))) return "bloqueado";
  await obterAutenticacao().api.sendVerificationOTP({ body: { email, type: "sign-in" }, headers: cabecalhos });
  return "ok";
}

export async function entrarComCodigo(
  emailDigitado: string,
  codigoDigitado: string,
  cabecalhos: Headers,
): Promise<{ resultado: Resultado; cookies: string[] }> {
  const email = normalizarEmail(emailDigitado);
  if (!email) return { resultado: "email_invalido", cookies: [] };
  const codigo = codigoDigitado.replace(/\s/g, "");
  if (!/^\d{6}$/.test(codigo)) return { resultado: "codigo_invalido", cookies: [] };
  if (!(await reservar("codigo-errado", email))) return { resultado: "bloqueado", cookies: [] };
  try {
    const { headers } = await obterAutenticacao().api.signInEmailOTP({
      body: { email, otp: codigo },
      headers: cabecalhos,
      returnHeaders: true,
    });
    await limparTentativas(email);
    return { resultado: "ok", cookies: headers.getSetCookie() };
  } catch (erro) {
    if (erro instanceof APIError && erro.statusCode < 500) return { resultado: "codigo_invalido", cookies: [] };
    throw erro;
  }
}
