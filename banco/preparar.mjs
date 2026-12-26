// Cria as tabelas e os papéis de conexão em um banco vazio.
// Uso: npm run banco:preparar  (lê .env.local)
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import pg from "pg";

/** Papéis criados por SQL. No Neon, os criados pelo painel ignoram o isolamento por linha. */
export const PAPEIS = /** @type {const} */ (["vantae_app", "vantae_loja", "vantae_admin", "vantae_parceiro", "vantae_entrada"]);

/** Troca usuário e senha de um endereço de conexão.
 * @param {string} url @param {string} papel @param {string} senha */
export function urlDoPapel(url, papel, senha) {
  const nova = new URL(url);
  nova.username = papel;
  nova.password = encodeURIComponent(senha);
  return nova.href;
}

/** @param {string} urlDono @param {Record<string, string | undefined>} senhas */
export async function prepararBanco(urlDono, senhas) {
  const esquema = await readFile(new URL("./esquema.sql", import.meta.url), "utf8");
  const dono = new pg.Client({ connectionString: urlDono });
  await dono.connect();
  try {
    await dono.query("BEGIN");
    await dono.query(esquema);
    for (const papel of PAPEIS) {
      const senha = senhas[papel];
      if (senha) await dono.query(`ALTER ROLE ${papel} LOGIN PASSWORD ${dono.escapeLiteral(senha)}`);
    }
    await dono.query("COMMIT");
  } catch (erro) {
    await dono.query("ROLLBACK");
    throw erro;
  } finally {
    await dono.end();
  }
}

/** Empresa e pessoas fictícias, para entrar no site em ambiente local.
 * @param {string} urlDono */
async function gravarExemplo(urlDono) {
  const dono = new pg.Client({ connectionString: urlDono });
  await dono.connect();
  try {
    await dono.query(await readFile(new URL("./exemplo.sql", import.meta.url), "utf8"));
  } finally {
    await dono.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { BANCO_URL_DONO, BANCO_URL_APP, BANCO_URL_ENTRADA, BANCO_URL_ADMIN, BANCO_URL_PARCEIRO, BANCO_URL_LOJA } = process.env;
  if (!BANCO_URL_DONO || !BANCO_URL_APP || !BANCO_URL_ENTRADA || !BANCO_URL_ADMIN || !BANCO_URL_PARCEIRO || !BANCO_URL_LOJA) {
    console.error("Defina as seis variáveis BANCO_URL_ em .env.local. Copie de .env.example.");
    process.exit(1);
  }
  try {
    const senhaDe = (/** @type {string} */ url) => decodeURIComponent(new URL(url).password);
    await prepararBanco(BANCO_URL_DONO, {
      vantae_app: senhaDe(BANCO_URL_APP),
      vantae_entrada: senhaDe(BANCO_URL_ENTRADA),
      vantae_admin: senhaDe(BANCO_URL_ADMIN),
      vantae_parceiro: senhaDe(BANCO_URL_PARCEIRO),
      vantae_loja: senhaDe(BANCO_URL_LOJA),
    });
    if (process.argv.includes("--exemplo")) await gravarExemplo(BANCO_URL_DONO);
    console.log("Banco pronto.");
  } catch (erro) {
    const codigo = /** @type {{ code?: string }} */ (erro).code;
    if (codigo === "42710" || codigo === "42P07") {
      console.error("Este servidor já foi preparado. Para recomeçar: docker compose down -v");
    } else {
      console.error(erro);
    }
    process.exit(1);
  }
}
