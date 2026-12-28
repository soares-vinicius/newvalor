// Cria a primeira conta da equipe, ou um link novo para ela, e mostra o endereço para criar a senha.
// Uso: BANCO_URL_DONO=… SITE_URL=https://… npm run producao:primeiro-acesso -- pessoa@exemplo.com.br
// Só para começar ou se ninguém da equipe consegue entrar. No dia a dia, use a tela Equipe.
import { createHash, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import pg from "pg";

/** @param {string} urlDono @param {string} site @param {string} email */
export async function primeiroAcesso(urlDono, site, email) {
  const codigo = randomBytes(32).toString("base64url");
  const dono = new pg.Client({ connectionString: urlDono });
  await dono.connect();
  try {
    await dono.query("INSERT INTO usuario (email, papel) VALUES (lower($1), 'admin') ON CONFLICT (email) DO NOTHING", [email]);
    const { rowCount } = await dono.query(
      `INSERT INTO link_de_acesso SELECT id, $2, now() + interval '7 days' FROM usuario WHERE email = lower($1) AND papel = 'admin'
       ON CONFLICT (usuario_id) DO UPDATE SET resumo = excluded.resumo, expira_em = excluded.expira_em`,
      [email, createHash("sha256").update(codigo).digest()],
    );
    if (!rowCount) throw new Error("Este e-mail já é de outro perfil. Use outro.");
  } finally {
    await dono.end();
  }
  return new URL(`/acesso/${codigo}`, site).href;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { BANCO_URL_DONO, SITE_URL } = process.env;
  const email = process.argv[2];
  if (!BANCO_URL_DONO || !SITE_URL || !email?.includes("@")) {
    console.error("Defina BANCO_URL_DONO e SITE_URL e informe o e-mail.");
    process.exit(1);
  }
  console.log(await primeiroAcesso(BANCO_URL_DONO, SITE_URL, email));
}
