import pg from "pg";
import { variavel } from "@/config/ambiente";
import { emDemonstracao, PERFIS } from "@/config/demonstracao";
import { conexoesDaEntrada, obterAutenticacao } from "./autenticacao";

/**
 * Entra em uma conta fictícia sem código por e-mail. Há duas travas: a variável DEMONSTRACAO e a função
 * recomecar_demonstracao, que só existe no banco criado por banco/demonstracao.mjs.
 * Devolve os cookies da sessão, ou null se não deixou entrar.
 */
export async function entrarNaDemonstracao(perfilId: string, cabecalhos: Headers): Promise<string[] | null> {
  const perfil = PERFIS.find(({ id }) => id === perfilId);
  if (!emDemonstracao() || !perfil) return null;
  const { email } = perfil;

  // Todas as visitas usam as mesmas contas, e um código novo anula o anterior: entra uma visita por vez.
  // Conexão própria, para quem espera não ocupar as da biblioteca de entrada.
  const fila = new pg.Client({ connectionString: variavel("BANCO_URL_ENTRADA") });
  await fila.connect();
  try {
    await fila.query("BEGIN");
    await fila.query("SELECT pg_advisory_xact_lock(hashtext('entrar-na-demonstracao'))");
    await conexoesDaEntrada().query("SELECT recomecar_demonstracao($1)", [email]);
    const { api } = obterAutenticacao();
    const otp = await api.createVerificationOTP({ body: { email, type: "sign-in" } });
    const { headers } = await api.signInEmailOTP({ body: { email, otp }, headers: cabecalhos, returnHeaders: true });
    await fila.query("COMMIT");
    return headers.getSetCookie();
  } finally {
    await fila.end(); // sem COMMIT, o banco desfaz e libera a fila
  }
}
