// Prepara o banco do site de demonstração a cada publicação. Uso: DEMONSTRACAO=1 node banco/demonstracao.mjs
// Com --restaurar, só volta aos dados de exemplo. Uso: npm run demonstracao:restaurar
// Se o esquema ou os exemplos mudaram, APAGA tudo e recria. Só mexe em banco vazio ou criado por este arquivo.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { criarEsquema, lerConexoes, PAPEIS } from "./preparar.mjs";

const ler = (/** @type {string} */ nome) => readFile(new URL(nome, import.meta.url), "utf8");

/** A função roda com o dono das tabelas; a entrada só consegue pedir para recomeçar.
 * @param {string} exemplo */
const funcaoDeRecomeco = (exemplo) => `
CREATE TABLE demonstracao (versao text NOT NULL, preparada_em timestamptz NOT NULL);

-- Volta aos dados de exemplo se passaram 24 horas ou se alguém tirou o acesso da conta pedida.
CREATE FUNCTION recomecar_demonstracao(p_email text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $recomeco$
DECLARE v_apagar uuid[];
BEGIN
  PERFORM 1 FROM demonstracao FOR UPDATE;  -- um recomeço por vez
  -- Todas as visitas usam as mesmas contas: quem entra não vê o que a visita anterior escreveu sobre si.
  -- O RH vê o perfil dos funcionários, então a entrada dele também apaga o que as visitas escreveram neles.
  SELECT array_agg(u.id) INTO v_apagar FROM usuario u
   WHERE u.email = p_email
      OR (u.papel = 'colaborador' AND EXISTS (SELECT 1 FROM usuario r WHERE r.email = p_email AND r.papel = 'rh'));
  DELETE FROM perfil WHERE usuario_id = ANY (v_apagar);
  -- O nome do convite é texto livre: só ficam os dos exemplos.
  DELETE FROM convite_familiar f USING colaborador c
   WHERE c.id = f.titular_id AND c.usuario_id = ANY (v_apagar) AND f.apelido NOT IN ('Davi', 'Mãe');
  UPDATE usuario SET nome = '' WHERE id = ANY (v_apagar) AND nome <> '';
  IF NOT EXISTS (SELECT 1 FROM demonstracao WHERE preparada_em > now() - interval '24 hours')
     OR NOT EXISTS (SELECT 1 FROM usuario u, contexto_do_usuario(u.id) WHERE u.email = p_email) THEN
    EXECUTE (SELECT 'TRUNCATE ' || string_agg(format('%I', tablename), ', ') || ' CASCADE'
             FROM pg_tables WHERE schemaname = 'public'
              -- A aplicação grava estas duas só quando liga; apagar com ela no ar quebraria o assistente.
              AND tablename NOT IN ('demonstracao', 'oauthResource', 'jwks'));
  ${exemplo}
  UPDATE demonstracao SET preparada_em = now();
  END IF;
  -- Carla mostra o primeiro acesso: cada entrada na conta dela encontra os termos por aceitar.
  IF p_email = 'carla@aurora.example' THEN
    UPDATE colaborador SET situacao = 'convidado', termos_aceitos_em = NULL, termos_versao = NULL WHERE email = p_email;
  END IF;
  -- Perfis inventados, para o RH ter o que conferir. O da Helena já foi validado.
  WITH novos AS (
    INSERT INTO perfil (usuario_id, telefone, cep, rua, numero, bairro, cidade, uf, conferido_em)
    SELECT id, '11900000000', '01001000', 'Rua Exemplo', '10', 'Centro', 'São Paulo', 'SP', CASE email WHEN 'helena@cedro.example' THEN now() END
      FROM usuario WHERE email IN ('ana@aurora.example', 'bruno@aurora.example', 'fabio@boreal.example', 'helena@cedro.example', 'igor@cedro.example')
    ON CONFLICT DO NOTHING RETURNING usuario_id)
  UPDATE usuario u SET nome = v.nome
    FROM novos, (VALUES ('ana@aurora.example', 'Ana Exemplo'), ('bruno@aurora.example', 'Bruno Exemplo'), ('fabio@boreal.example', 'Fábio Exemplo'),
                        ('helena@cedro.example', 'Helena Exemplo'), ('igor@cedro.example', 'Igor Exemplo')) AS v (email, nome)
   WHERE u.id = novos.usuario_id AND u.email = v.email;
END $recomeco$;
REVOKE EXECUTE ON FUNCTION recomecar_demonstracao(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION recomecar_demonstracao(text) TO vantae_entrada;`;

/** Devolve true se recriou o banco.
 * @param {string} urlDono @param {Record<string, string | undefined>} senhas */
export async function prepararDemonstracao(urlDono, senhas) {
  const funcao = funcaoDeRecomeco((await ler("./exemplo.sql")) + (await ler("./exemplo-demonstracao.sql")));
  // Papel novo com senha também recria: é na criação que a senha entra no banco.
  const papeis = Object.keys(senhas).sort().join();
  const versao = createHash("sha256").update((await ler("./esquema.sql")) + funcao + papeis).digest("hex");
  const dono = new pg.Client({ connectionString: urlDono });
  await dono.connect();
  try {
    await dono.query("BEGIN");
    const { rows } = await dono.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
    if (rows.some(({ tablename }) => tablename === "demonstracao")) {
      const atual = await dono.query("SELECT versao FROM demonstracao FOR UPDATE");
      if (atual.rows[0]?.versao === versao) {
        await dono.query("COMMIT");
        return false;
      }
    } else if (rows.length) {
      throw new Error("Este banco tem tabelas e não é o da demonstração. Nada foi apagado.");
    }
    await dono.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public; GRANT USAGE ON SCHEMA public TO PUBLIC");
    // Os papéis ficam: conexões abertas, como as do pooler do Neon, continuam presas ao papel antigo se ele for recriado.
    const existentes = await dono.query("SELECT rolname FROM pg_roles WHERE rolname = ANY($1)", [PAPEIS]);
    await criarEsquema(dono, senhas, existentes.rows.map(({ rolname }) => rolname));
    await dono.query(funcao);
    // Data antiga: a própria função grava os exemplos.
    await dono.query("INSERT INTO demonstracao VALUES ($1, '-infinity')", [versao]);
    await dono.query("SELECT recomecar_demonstracao('')");
    await dono.query("COMMIT");
    return true;
  } catch (erro) {
    await dono.query("ROLLBACK");
    throw erro;
  } finally {
    await dono.end();
  }
}

/** Volta aos dados de exemplo na hora, sem esperar as 24 horas.
 * @param {string} urlDono */
export async function restaurarDemonstracao(urlDono) {
  const dono = new pg.Client({ connectionString: urlDono });
  await dono.connect();
  try {
    const { rows } = await dono.query("SELECT to_regclass('public.demonstracao') IS NOT NULL AS existe");
    if (!rows[0].existe) throw new Error("Este banco não é o da demonstração. Nada foi apagado.");
    await dono.query("BEGIN");
    await dono.query("UPDATE demonstracao SET preparada_em = '-infinity'");
    await dono.query("SELECT recomecar_demonstracao('')");
    await dono.query("COMMIT");
  } finally {
    await dono.end(); // se algo falhou, fechar a conexão desfaz a transação
  }
}

const executado = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (executado && process.argv.includes("--restaurar")) {
  if (!process.env.BANCO_URL_DONO) {
    console.error("Defina BANCO_URL_DONO com o banco da demonstração.");
    process.exit(1);
  }
  try {
    await restaurarDemonstracao(process.env.BANCO_URL_DONO);
    console.log("Dados de exemplo restaurados.");
  } catch (erro) {
    console.error(erro instanceof Error ? erro.message : erro);
    process.exit(1);
  }
} else if (executado && process.env.DEMONSTRACAO === "1") {
  const conexoes = lerConexoes(process.env);
  if (!conexoes) {
    console.error("Defina as seis variáveis BANCO_URL_ do banco da demonstração.");
    process.exit(1);
  }
  const recriou = await prepararDemonstracao(conexoes.urlDono, conexoes.senhas);
  console.log(recriou ? "Banco da demonstração recriado." : "Banco da demonstração já estava em dia.");
}
