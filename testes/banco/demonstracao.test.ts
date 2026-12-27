import pg from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { prepararDemonstracao, restaurarDemonstracao } from "../../banco/demonstracao.mjs";
import { obterSessao } from "../../src/acesso/sessao";
import { PERFIS } from "../../src/config/demonstracao";
import { encerrarEntrada } from "../../src/entrada/autenticacao";
import { entrarNaDemonstracao } from "../../src/entrada/demonstracao";
import { apagarDados } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const SEM_COOKIE = new Headers();
const senhaDe = (url: string) => new URL(url).password;
const senhas = {
  vantae_app: senhaDe(inject("urlApp")),
  vantae_loja: senhaDe(inject("urlLoja")),
  vantae_admin: senhaDe(inject("urlAdmin")),
  vantae_parceiro: senhaDe(inject("urlParceiro")),
  vantae_entrada: senhaDe(inject("urlEntrada")),
};
const preparar = () => prepararDemonstracao(inject("urlDono"), senhas);
const contar = async (tabela: string) => (await dono.query(`SELECT count(*)::int AS n FROM ${tabela}`)).rows[0].n;

beforeAll(async () => {
  process.env.BANCO_URL_ENTRADA = inject("urlEntrada");
  process.env.SITE_URL = "http://localhost:3000";
  process.env.ENTRADA_SEGREDO = "segredo-usado-somente-nos-testes-0000";
  await dono.connect();
});

afterEach(() => vi.unstubAllEnvs());

afterAll(async () => {
  await encerrarEntrada();
  await dono.query("DROP FUNCTION IF EXISTS recomecar_demonstracao(text); DROP TABLE IF EXISTS demonstracao");
  await apagarDados(dono);
  await dono.end();
});

describe("fora do banco da demonstração", () => {
  it("não apaga um banco que já tem tabelas", async () => {
    await dono.query("INSERT INTO marca (nome) VALUES ('Marca que fica')");
    await expect(preparar()).rejects.toThrow("Nada foi apagado");
    await expect(restaurarDemonstracao(inject("urlDono"))).rejects.toThrow("Nada foi apagado");
    expect(await contar("marca")).toBe(1);
    await apagarDados(dono);
  });

  it("não deixa entrar sem código, nem com a variável ligada por engano", async () => {
    await dono.query("INSERT INTO usuario (email, papel) VALUES ('admin@vantae.example', 'admin')");
    expect(await entrarNaDemonstracao("equipe", SEM_COOKIE)).toBeNull();
    vi.stubEnv("DEMONSTRACAO", "1");
    await expect(entrarNaDemonstracao("equipe", SEM_COOKIE)).rejects.toMatchObject({ code: "42883" });
    expect(await contar("sessao")).toBe(0);
    await apagarDados(dono);
  });
});

describe("no banco da demonstração", () => {
  beforeAll(async () => {
    // Marca o banco de teste como da demonstração, de uma versão antiga.
    await dono.query("CREATE TABLE demonstracao (versao text NOT NULL, preparada_em timestamptz NOT NULL)");
    await dono.query("INSERT INTO demonstracao VALUES ('antiga', now())");
    expect(await preparar()).toBe(true);
  });

  it("só recria quando o esquema ou os exemplos mudam", async () => {
    await dono.query("INSERT INTO marca (nome) VALUES ('Criada na visita')");
    expect(await preparar()).toBe(false);
    expect((await dono.query("SELECT 1 FROM marca WHERE nome = 'Criada na visita'")).rowCount).toBe(1);
  });

  it("recria quando um papel passa a ter senha", async () => {
    const semLoja = Object.fromEntries(Object.entries(senhas).filter(([papel]) => papel !== "vantae_loja"));
    expect(await prepararDemonstracao(inject("urlDono"), semLoja)).toBe(true);
    expect(await preparar()).toBe(true);
  });

  it("conexão aberta antes de recriar o banco continua funcionando", async () => {
    vi.stubEnv("DEMONSTRACAO", "1");
    const aberta = new pg.Client({ connectionString: inject("urlEntrada") });
    await aberta.connect();
    await dono.query("UPDATE demonstracao SET versao = 'antiga'");
    expect(await preparar()).toBe(true);
    await aberta.query("SELECT recomecar_demonstracao($1)", [PERFIS[0].email]);
    await aberta.end();
  });

  it.each([
    ["funcionario", "colaborador"],
    ["rh", "rh"],
    ["parceiro", "parceiro"],
    ["equipe", "admin"],
  ])("o perfil %s entra sem código", async (perfil, papel) => {
    vi.stubEnv("DEMONSTRACAO", "1");
    const cookies = await entrarNaDemonstracao(perfil, SEM_COOKIE);
    const cookie = cookies!.map((linha) => linha.split(";")[0]).join("; ");
    expect(await obterSessao(new Headers({ cookie }))).toMatchObject({ papel });
  });

  it("visitas simultâneas ao mesmo perfil entram", async () => {
    vi.stubEnv("DEMONSTRACAO", "1");
    const entradas = await Promise.all([1, 2, 3, 4].map(() => entrarNaDemonstracao("rh", SEM_COOKIE)));
    expect(entradas).not.toContain(null);
  });

  it("quem entra não vê o que a visita anterior escreveu no perfil", async () => {
    vi.stubEnv("DEMONSTRACAO", "1");
    await dono.query("UPDATE usuario SET nome = 'Visita'");
    await dono.query("INSERT INTO perfil (usuario_id, telefone) SELECT id, '11912345678' FROM usuario ON CONFLICT DO NOTHING");
    await entrarNaDemonstracao("rh", SEM_COOKIE);
    const doRh = "u.email = 'rh@aurora.example'";
    const sobrou = `SELECT 1 FROM usuario u LEFT JOIN perfil p ON p.usuario_id = u.id WHERE (u.nome <> '' OR p.usuario_id IS NOT NULL)`;
    expect((await dono.query(`${sobrou} AND ${doRh}`)).rowCount).toBe(0);
    expect((await dono.query(`${sobrou} AND NOT ${doRh}`)).rowCount).toBeGreaterThan(0);
  });

  it("quando o RH entra, os funcionários voltam ao perfil inventado", async () => {
    vi.stubEnv("DEMONSTRACAO", "1");
    await dono.query("UPDATE usuario SET nome = 'Visita' WHERE papel = 'colaborador'");
    await dono.query("DELETE FROM perfil");
    await dono.query("INSERT INTO perfil (usuario_id, telefone) SELECT id, '11912345678' FROM usuario");
    await entrarNaDemonstracao("rh", SEM_COOKIE);
    const { rows } = await dono.query(
      "SELECT DISTINCT u.nome, p.telefone FROM usuario u LEFT JOIN perfil p ON p.usuario_id = u.id WHERE u.papel = 'colaborador' ORDER BY 1",
    );
    expect(rows).toContainEqual({ nome: "Ana Exemplo", telefone: "11900000000" });
    expect(rows.filter(({ nome, telefone }) => nome === "Visita" || telefone === "11912345678")).toEqual([]);
  });

  it("nenhuma outra conta entra, e sem a variável ninguém entra", async () => {
    expect(await entrarNaDemonstracao("rh", SEM_COOKIE)).toBeNull();
    vi.stubEnv("DEMONSTRACAO", "1");
    for (const outro of ["", "admin", "bruno@aurora.example"]) {
      expect(await entrarNaDemonstracao(outro, SEM_COOKIE)).toBeNull();
    }
  });

  it("o recomeço não apaga o endereço do assistente, que a aplicação grava só ao ligar", async () => {
    vi.stubEnv("DEMONSTRACAO", "1");
    await dono.query(`INSERT INTO "oauthResource" (identifier, name) VALUES ('https://teste.example/mcp', 'teste')`);
    await dono.query("UPDATE demonstracao SET preparada_em = now() - interval '25 hours'");
    await entrarNaDemonstracao("rh", SEM_COOKIE);
    expect((await dono.query(`DELETE FROM "oauthResource" WHERE name = 'teste'`)).rowCount).toBe(1);
  });

  it("volta ao início depois de 24 horas", async () => {
    vi.stubEnv("DEMONSTRACAO", "1");
    await dono.query("INSERT INTO marca (nome) VALUES ('Some amanhã')");
    const visita = async () => {
      expect(await entrarNaDemonstracao("equipe", SEM_COOKIE)).not.toBeNull();
      return (await dono.query("SELECT 1 FROM marca WHERE nome = 'Some amanhã'")).rowCount;
    };
    expect(await visita()).toBe(1);
    await dono.query("UPDATE demonstracao SET preparada_em = now() - interval '25 hours'");
    expect(await visita()).toBe(0);
  });

  it("um comando restaura os dados na hora", async () => {
    await restaurarDemonstracao(inject("urlDono"));
    const retrato = async () =>
      (await dono.query("SELECT (SELECT count(*) FROM empresa) e, (SELECT count(*) FROM marca) m, (SELECT count(*) FROM colaborador) c, (SELECT count(*) FROM oferta) o")).rows[0];
    const inicio = await retrato();
    await dono.query("INSERT INTO marca (nome) VALUES ('Criada na visita')");
    await dono.query("DELETE FROM oferta_loja");
    await dono.query("UPDATE colaborador SET situacao = 'desligado'");
    await restaurarDemonstracao(inject("urlDono"));
    expect(await retrato()).toEqual(inicio);
    expect(await contar("oferta_loja")).toBeGreaterThan(0);
    expect((await dono.query("SELECT 1 FROM colaborador WHERE situacao = 'desligado'")).rowCount).toBe(0);
  });

  it("os dados prontos têm mais de uma empresa, marca e pessoa, todas fictícias", async () => {
    await restaurarDemonstracao(inject("urlDono"));
    for (const tabela of ["empresa", "marca", "colaborador"]) expect(await contar(tabela)).toBeGreaterThan(1);
    expect((await dono.query("SELECT 1 FROM usuario WHERE email NOT LIKE '%.example'")).rowCount).toBe(0);
    expect((await dono.query("SELECT 1 FROM colaborador WHERE email NOT LIKE '%.example'")).rowCount).toBe(0);
  });

  it.each(PERFIS)("se uma visita tirar o acesso de $nome, a próxima ainda entra", async ({ id, email }) => {
    vi.stubEnv("DEMONSTRACAO", "1");
    await dono.query("UPDATE colaborador SET situacao = 'desligado' WHERE email = $1", [email]);
    await dono.query("UPDATE empresa SET situacao = 'suspensa'");
    await dono.query("UPDATE marca SET situacao = 'inativa'");
    expect(await entrarNaDemonstracao(id, SEM_COOKIE)).not.toBeNull();
  });
});
