// Prepara o banco do site de produção a cada publicação. Uso: PRODUCAO=1 node banco/producao.mjs
// Nunca apaga: cria as tabelas em um banco vazio e, depois, só aplica os arquivos novos de banco/migracoes/.
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import pg from "pg";
import { criarEsquema, lerConexoes, PAPEIS } from "./preparar.mjs";

const PASTA = fileURLToPath(new URL("./migracoes", import.meta.url));
const CRIACAO = "criação";

/** Comentário e espaço não mudam o banco, então não pedem migração.
 * @param {string} sql */
export const resumirEsquema = (sql) =>
  createHash("sha256").update(sql.replace(/--.*$/gm, "").replace(/\s+/g, " ").trim()).digest("hex");

/** Devolve o que foi aplicado, na ordem.
 * @param {string} urlDono @param {Record<string, string | undefined>} senhas
 * @param {{ pasta?: string, esquema?: string }} [opcoes] só os testes trocam */
export async function prepararProducao(urlDono, senhas, { pasta = PASTA, esquema } = {}) {
  const resumo = resumirEsquema(esquema ?? (await readFile(new URL("./esquema.sql", import.meta.url), "utf8")));
  const arquivos = (await readdir(pasta)).filter((nome) => nome.endsWith(".sql")).sort();
  const dono = new pg.Client({ connectionString: urlDono });
  await dono.connect();
  try {
    await dono.query("BEGIN");
    await dono.query("SELECT pg_advisory_xact_lock(hashtext('preparar-producao'))"); // uma publicação por vez
    const { rows } = await dono.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
    const tabelas = rows.map(({ tablename }) => tablename);
    /** @param {string} nome */
    const anotar = (nome) => dono.query("INSERT INTO migracao (nome, esquema) VALUES ($1, $2)", [nome, resumo]);

    /** @type {string[]} */
    let aplicadas = [];
    if (tabelas.length === 0) {
      const { rows: papeis } = await dono.query("SELECT rolname FROM pg_roles WHERE rolname = ANY($1)", [PAPEIS]);
      await criarEsquema(dono, senhas, papeis.map(({ rolname }) => rolname));
      await dono.query(`CREATE TABLE migracao (
        ordem int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, nome text NOT NULL UNIQUE,
        esquema text NOT NULL, aplicada_em timestamptz NOT NULL DEFAULT now())`);
      // O esquema completo já traz o que as migrações existentes fazem.
      for (const nome of [CRIACAO, ...arquivos]) await anotar(nome);
      aplicadas = [CRIACAO];
    } else if (tabelas.includes("demonstracao")) {
      throw new Error("Este banco é o da demonstração, que é apagado e recriado. Use outro para a produção.");
    } else if (!tabelas.includes("migracao")) {
      throw new Error("Este banco tem tabelas e não é o da produção. Nada mudou.");
    } else {
      const { rows: feitas } = await dono.query("SELECT nome, esquema FROM migracao ORDER BY ordem");
      const nomes = feitas.map(({ nome }) => nome);
      aplicadas = arquivos.filter((nome) => !nomes.includes(nome));
      if (aplicadas.length === 0 && feitas.at(-1).esquema !== resumo) {
        throw new Error("banco/esquema.sql mudou sem um arquivo novo em banco/migracoes/. Nada mudou no banco.");
      }
      for (const nome of aplicadas) {
        await dono.query(await readFile(path.join(pasta, nome), "utf8"));
        await anotar(nome);
      }
    }
    await dono.query("COMMIT");
    return aplicadas;
  } catch (erro) {
    await dono.query("ROLLBACK");
    throw erro;
  } finally {
    await dono.end();
  }
}

const executado = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (executado && process.env.PRODUCAO === "1") {
  const conexoes = lerConexoes(process.env);
  if (process.env.DEMONSTRACAO === "1" || !conexoes) {
    console.error("Para a produção, defina as seis variáveis BANCO_URL_ e tire DEMONSTRACAO.");
    process.exit(1);
  }
  const aplicadas = await prepararProducao(conexoes.urlDono, conexoes.senhas);
  console.log(aplicadas.length ? `Banco de produção: ${aplicadas.join(", ")}.` : "Banco de produção já estava em dia.");
}
