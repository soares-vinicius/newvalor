import { globSync } from "node:fs";
import { NextRequest } from "next/server";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it, vi } from "vitest";
import type { Contexto } from "../../src/acesso/contexto";
import { encerrarBanco, comContexto } from "../../src/banco/conexao";
import { apagarDados, AURORA, BRISA, criarDados, MARCA, PESSOA_AURORA, RH_AURORA } from "./dados";

const sessao = vi.hoisted(() => ({ atual: null as Contexto | null }));
vi.mock("../../src/acesso/sessao", () => ({ obterSessao: async () => sessao.atual }));

const dono = new pg.Client({ connectionString: inject("urlDono") });

/** Tabelas com dado de empresa, lidas do próprio banco: tabela nova entra sozinha no teste. */
async function tabelasDeEmpresa(): Promise<string[]> {
  const { rows } = await dono.query<{ tabela: string }>(`
    SELECT c.relname AS tabela FROM pg_class c
     WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
       AND (c.relname = 'empresa' OR EXISTS (
         SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'empresa_id' AND NOT a.attisdropped))
     ORDER BY 1`);
  return rows.map(({ tabela }) => tabela);
}

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.BANCO_CONEXOES = "1"; // força a reutilizar a mesma conexão entre empresas
  await dono.connect();
  await criarDados(dono);
  await dono.query("INSERT INTO adesao_mensal VALUES ($1, '2026-10-01', 50, 20)", [BRISA.empresa]);
});

afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

describe("papéis de conexão", () => {
  it("não ignoram o isolamento por linha nem são donos de tabela", async () => {
    const { rows } = await dono.query(`
      SELECT rolname, rolsuper, rolbypassrls, rolcreaterole,
             (SELECT count(*)::int FROM pg_class WHERE relowner = r.oid) AS tabelas,
             (SELECT count(*)::int FROM pg_auth_members WHERE member = r.oid) AS grupos
        FROM pg_roles r WHERE rolname IN ('vantae_admin', 'vantae_app', 'vantae_entrada', 'vantae_loja', 'vantae_parceiro') ORDER BY 1`);
    const semPoder = { rolsuper: false, rolbypassrls: false, rolcreaterole: false, tabelas: 0, grupos: 0 };
    expect(rows).toEqual([
      { rolname: "vantae_admin", ...semPoder },
      { rolname: "vantae_app", ...semPoder },
      { rolname: "vantae_entrada", ...semPoder },
      { rolname: "vantae_loja", ...semPoder },
      { rolname: "vantae_parceiro", ...semPoder },
    ]);
  });

  it("a aplicação entra como vantae_app", async () => {
    const { rows } = await comContexto(RH_AURORA, (banco) => banco.query("SELECT session_user AS papel"));
    expect(rows).toEqual([{ papel: "vantae_app" }]);
  });
});

describe("isolamento no banco", () => {
  it("toda tabela com dado de empresa tem isolamento por linha ligado", async () => {
    const tabelas = await tabelasDeEmpresa();
    expect(tabelas).toContain("colaborador");
    const { rows } = await dono.query(
      "SELECT relname FROM pg_class WHERE relname = ANY($1) AND relnamespace = 'public'::regnamespace AND NOT relrowsecurity",
      [tabelas],
    );
    expect(rows).toEqual([]);
  });

  it.each([RH_AURORA, PESSOA_AURORA])("$papel da Aurora não lê nenhuma linha da Brisa", async (contexto) => {
    for (const tabela of await tabelasDeEmpresa()) {
      const coluna = tabela === "empresa" ? "id" : "empresa_id";
      const consulta = `SELECT count(*)::int AS linhas FROM ${tabela} WHERE ${coluna} = $1`;
      const existe = await dono.query(consulta, [BRISA.empresa]);
      expect(existe.rows[0].linhas, `falta dado de teste em ${tabela}`).toBeGreaterThan(0);

      const linhas = await comContexto(contexto, (banco) => banco.query(consulta, [BRISA.empresa])).then(
        ({ rows }) => rows[0].linhas,
        (erro: { code?: string }) => {
          if (erro.code === "42501") return 0; // sem permissão na tabela inteira
          throw erro;
        },
      );
      expect(linhas, tabela).toBe(0);
    }
  });

  it("a empresa de um pedido não sobra para o próximo na mesma conexão", async () => {
    const nomes = (contexto: Contexto) =>
      comContexto(contexto, (banco) => banco.query("SELECT nome FROM empresa")).then(({ rows }) => rows);
    expect(await nomes(RH_AURORA)).toEqual([{ nome: "Empresa Aurora" }]);
    expect(await nomes({ papel: "rh", usuarioId: BRISA.rh, empresaId: BRISA.empresa })).toEqual([{ nome: "Empresa Brisa" }]);

    const app = new pg.Client({ connectionString: inject("urlApp") });
    await app.connect();
    expect((await app.query("SELECT nome FROM empresa")).rows).toEqual([]);
    await app.end();
  });

  it("um erro desfaz a gravação e devolve a conexão limpa", async () => {
    await expect(
      comContexto(RH_AURORA, async (banco) => {
        await banco.query("UPDATE colaborador SET email = 'outro@aurora.example'");
        throw new Error("falha de teste");
      }),
    ).rejects.toThrow("falha de teste");
    const { rows } = await comContexto(RH_AURORA, (banco) => banco.query("SELECT email FROM colaborador"));
    expect(rows).toEqual([{ email: "pessoa@aurora.example" }]);
  });
});

/** Cada rota precisa de um caso aqui: o que é da Aurora e o que é da Brisa. */
const ROTAS: Record<string, { proprio: Record<string, string>; alheio: Record<string, string> }> = {
  "api/empresas/[empresaId]": {
    proprio: { empresaId: AURORA.empresa },
    alheio: { empresaId: BRISA.empresa },
  },
  "api/relatorio/[mes]": {
    proprio: { mes: "2026-12" },
    alheio: { mes: "2026-10" }, // só a Brisa tem este mês
  },
};

/** Promoção é igual para todas as empresas, então a imagem dela tem um teste próprio, logo abaixo. */
const DO_CATALOGO = ["api/imagens/[id]"];

/** Recebe o aparelho no corpo do pedido, então tem um teste próprio, no fim. */
const DO_APARELHO = ["api/aviso"];

/** Sem sessão por cookie: o acesso vem do assistente de IA, e testes/banco/assistente.test.ts prova o isolamento. */
const DO_ASSISTENTE = ["api/auth/[...caminho]", "mcp"];

/** Sem sessão: a empresa vem da chave, e testes/banco/folha.test.ts prova o isolamento. */
const DA_FOLHA = ["api/folha"];

/** Antes da sessão: testes/banco/login-da-empresa.test.ts prova que uma empresa não abre conta de outra. */
const DA_ENTRADA = ["api/login-da-empresa"];

describe("isolamento em toda rota", () => {
  const rotas = globSync("src/app/**/route.ts").map((arquivo) =>
    arquivo.replaceAll("\\", "/").replace("src/app/", "").replace("/route.ts", ""),
  );

  beforeEach(() => {
    sessao.atual = null;
  });

  it("nenhuma rota fica sem teste de isolamento", () => {
    expect(rotas.sort()).toEqual([...Object.keys(ROTAS), ...DO_CATALOGO, ...DO_APARELHO, ...DO_ASSISTENTE, ...DA_FOLHA, ...DA_ENTRADA].sort());
  });

  describe.each(Object.entries(ROTAS))("%s", (rota, { proprio, alheio }) => {
    async function pedir(parametros: Record<string, string>) {
      const { GET } = await import(/* @vite-ignore */ `../../src/app/${rota}/route.ts`);
      return (await GET(new NextRequest("http://localhost/"), {
        params: Promise.resolve(parametros),
      })) as Response;
    }

    it("recusa quem não entrou", async () => {
      expect((await pedir(proprio)).status).toBe(401);
    });

    it("entrega o dado da própria empresa", async () => {
      sessao.atual = RH_AURORA;
      expect((await pedir(proprio)).status).toBe(200);
    });

    it.each([RH_AURORA, PESSOA_AURORA])("recusa $papel que pede dado de outra empresa", async (contexto) => {
      sessao.atual = contexto;
      const resposta = await pedir(alheio);
      expect([403, 404]).toContain(resposta.status);
      expect(await resposta.text()).not.toContain("Brisa");
    });
  });
});

describe("api/imagens/[id]", () => {
  const FECHADA = "ffffffff-0000-4000-8000-000000000001";
  const EM_ANALISE = "ffffffff-0000-4000-8000-000000000002";
  const ABERTA = "ffffffff-0000-4000-8000-000000000003";

  beforeAll(async () => {
    await dono.query(`
      INSERT INTO imagem_da_oferta (id, marca_id, jpeg)
        SELECT id::uuid, '${MARCA}', '\\xffd8ff' FROM unnest(ARRAY['${FECHADA}', '${EM_ANALISE}', '${ABERTA}']) id;
      INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao, publica, imagem_id)
        SELECT '${MARCA}', 'x', 'casa', 5, now(), now() + interval '1 day', 1, 1, situacao::situacao_oferta, publica, imagem::uuid
          FROM (VALUES ('publicada', false, '${FECHADA}'), ('em_analise', true, '${EM_ANALISE}'), ('publicada', true, '${ABERTA}'))
               AS v (situacao, publica, imagem)`);
  });

  async function pedir(contexto: Contexto | null, id: string) {
    sessao.atual = contexto;
    const { GET } = await import("../../src/app/api/imagens/[id]/route");
    return (await GET(new NextRequest("http://localhost/"), { params: Promise.resolve({ id }) })) as Response;
  }

  it("quem não entrou só recebe a de promoção pública", async () => {
    const aberta = await pedir(null, ABERTA);
    expect(aberta.status).toBe(200);
    expect(aberta.headers.get("content-type")).toBe("image/jpeg");
    expect((await pedir(null, FECHADA)).status).toBe(404);
    expect((await pedir(null, EM_ANALISE)).status).toBe(404);
  });

  it.each([RH_AURORA, PESSOA_AURORA])("$papel não recebe a que a equipe ainda não aprovou", async (contexto) => {
    expect((await pedir(contexto, FECHADA)).status).toBe(200);
    expect((await pedir(contexto, EM_ANALISE)).status).toBe(404);
  });
});

describe("api/aviso", () => {
  async function pedir(contexto: Contexto | null, aparelho: string) {
    sessao.atual = contexto;
    const { POST } = await import("../../src/app/api/aviso/route");
    const pedido = new NextRequest("http://localhost/", { method: "POST", body: `https://fcm.googleapis.com/${aparelho}` });
    return (await POST(pedido, { params: Promise.resolve({}) })) as Response;
  }

  it("só responde à própria pessoa", async () => {
    expect((await pedir(PESSOA_AURORA, "Aurora")).status).toBe(200);
    expect((await pedir(PESSOA_AURORA, "Brisa")).status).toBe(404);
    expect((await pedir(RH_AURORA, "Aurora")).status).toBe(403);
    expect((await pedir(null, "Aurora")).status).toBe(401);
  });
});
