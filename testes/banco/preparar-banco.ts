import { randomBytes } from "node:crypto";
import pg from "pg";
import type { TestProject } from "vitest/node";
import { PAPEIS, prepararBanco, urlDoPapel } from "../../banco/preparar.mjs";

declare module "vitest" {
  export interface ProvidedContext {
    urlDono: string;
    urlApp: string;
    urlEntrada: string;
    urlLoja: string;
    urlAdmin: string;
    urlParceiro: string;
  }
}

/** Cria um banco descartável, com dono sem superpoder, como no Neon. Apaga tudo no fim. */
export default async function preparar(projeto: TestProject) {
  const urlServidor = process.env.BANCO_URL_TESTE;
  if (!urlServidor) throw new Error("Defina BANCO_URL_TESTE com um Postgres descartável. Veja o README.");

  const servidor = new pg.Client({ connectionString: urlServidor });
  await servidor.connect();
  const { rowCount } = await servidor.query("SELECT 1 FROM pg_roles WHERE rolname LIKE 'vantae\\_%'");
  if (rowCount) {
    await servidor.end();
    throw new Error("Este servidor já tem papéis vantae_*. Use um servidor descartável.");
  }

  const banco = `vantae_teste_${process.pid}`;
  const dono = "vantae_dono_teste";
  const senha = () => randomBytes(16).toString("hex");
  const senhaDono = senha();
  const senhas = Object.fromEntries(PAPEIS.map((papel) => [papel, senha()]));

  const limpar = async () => {
    await servidor.query(`DROP DATABASE IF EXISTS ${banco} WITH (FORCE)`);
    await servidor.query(`DROP ROLE IF EXISTS ${[...PAPEIS, dono].join(", ")}`);
    await servidor.end();
  };

  try {
    await servidor.query(`CREATE ROLE ${dono} LOGIN CREATEROLE NOSUPERUSER PASSWORD '${senhaDono}'`);
    await servidor.query(`CREATE DATABASE ${banco} OWNER ${dono}`);
    const doBanco = new URL(urlServidor);
    doBanco.pathname = `/${banco}`;
    const urlDono = urlDoPapel(doBanco.href, dono, senhaDono);
    await prepararBanco(urlDono, senhas);
    projeto.provide("urlDono", urlDono);
    projeto.provide("urlApp", urlDoPapel(urlDono, "vantae_app", senhas.vantae_app!));
    projeto.provide("urlEntrada", urlDoPapel(urlDono, "vantae_entrada", senhas.vantae_entrada!));
    projeto.provide("urlLoja", urlDoPapel(urlDono, "vantae_loja", senhas.vantae_loja!));
    projeto.provide("urlAdmin", urlDoPapel(urlDono, "vantae_admin", senhas.vantae_admin!));
    projeto.provide("urlParceiro", urlDoPapel(urlDono, "vantae_parceiro", senhas.vantae_parceiro!));
  } catch (erro) {
    await limpar();
    throw erro;
  }
  return limpar;
}
