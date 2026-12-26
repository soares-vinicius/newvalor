import { APIError } from "better-auth/api";
import { emDemonstracao, PERFIS } from "@/config/demonstracao";
import { conexoesDaEntrada, obterAutenticacao } from "./autenticacao";

const TENTATIVAS = 3;

/**
 * Entra em uma conta fictícia sem código por e-mail. Há duas travas: a variável DEMONSTRACAO e a função
 * recomecar_demonstracao, que só existe no banco criado por banco/demonstracao.mjs.
 * Devolve os cookies da sessão, ou null se não deixou entrar.
 */
export async function entrarNaDemonstracao(perfilId: string, cabecalhos: Headers): Promise<string[] | null> {
  const perfil = PERFIS.find(({ id }) => id === perfilId);
  if (!emDemonstracao() || !perfil) return null;
  const { email } = perfil;
  await conexoesDaEntrada().query("SELECT recomecar_demonstracao($1)", [email]);

  const { api } = obterAutenticacao();
  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
    const otp = await api.createVerificationOTP({ body: { email, type: "sign-in" } });
    try {
      const { headers } = await api.signInEmailOTP({ body: { email, otp }, headers: cabecalhos, returnHeaders: true });
      return headers.getSetCookie();
    } catch (erro) {
      // Outra visita escolheu o mesmo perfil no mesmo instante e trocou o código.
      if (!(erro instanceof APIError && erro.statusCode < 500)) throw erro;
    }
  }
  return null;
}
