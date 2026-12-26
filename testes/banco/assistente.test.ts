import { createHash, randomBytes } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it, vi } from "vitest";
import { GET as rotaGet, POST as rotaPost } from "../../src/app/api/auth/[...caminho]/route";
import { GET as metadadosDoRecurso } from "../../src/app/.well-known/oauth-protected-resource/[[...caminho]]/route";
import { GET as metadadosDaAutorizacao } from "../../src/app/.well-known/oauth-authorization-server/[[...caminho]]/route";
import type { ContextoDeEmpresa } from "../../src/acesso/contexto";
import { continuarAutorizacao, pedidoDeAutorizacao } from "../../src/assistente/continuar";
import { permitidas } from "../../src/assistente/permissoes";
import { atenderAssistente } from "../../src/assistente/servidor";
import { encerrarBanco } from "../../src/banco/conexao";
import { encerrarEntrada, obterAutenticacao } from "../../src/entrada/autenticacao";
import { buscarPainel } from "../../src/relatorio/painel";
import { apagarDados, AURORA, BRISA, criarDados, RH_AURORA } from "./dados";

const SITE = "http://localhost:3000";
const MCP = `${SITE}/mcp`;
const CLIENTE = "https://assistente.example/cliente.json";
const VOLTA = "https://assistente.example/volta";

// O assistente de teste não existe na internet: o documento dele é devolvido aqui.
vi.mock("@better-auth/cimd/node", () => ({
  fetchClientMetadataResource: async () =>
    Response.json({
      client_id: "https://assistente.example/cliente.json",
      client_name: "Assistente de teste",
      redirect_uris: ["https://assistente.example/volta"],
      grant_types: ["authorization_code"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
}));

const dono = new pg.Client({ connectionString: inject("urlDono") });

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.BANCO_URL_ENTRADA = inject("urlEntrada");
  process.env.SITE_URL = SITE;
  process.env.ENTRADA_SEGREDO = "segredo-usado-somente-nos-testes-0000";
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
});
afterAll(async () => {
  await encerrarEntrada();
  await encerrarBanco();
  await apagarDados(dono);
  await dono.query('TRUNCATE "oauthClient" CASCADE');
  await dono.end();
});

const rota = (metodo: typeof rotaGet, url: string, opcoes?: RequestInit) =>
  metodo(new Request(url, { redirect: "manual", ...opcoes }), {
    params: Promise.resolve({ caminho: new URL(url).pathname.replace("/api/auth/", "").split("/") }),
  });

/** Entra direto pela biblioteca, sem passar pelo e-mail. */
async function entrarComo(email: string): Promise<Headers> {
  const { api } = obterAutenticacao();
  const otp = await api.createVerificationOTP({ body: { email, type: "sign-in" } });
  const { headers } = await api.signInEmailOTP({ body: { email, otp }, returnHeaders: true });
  return new Headers({ cookie: headers.getSetCookie().map((biscoito) => biscoito.split(";")[0]).join("; ") });
}

const segredo = randomBytes(32).toString("base64url");
const pedir = (cabecalhos: Headers, mudar: Record<string, string> = {}) => {
  const pedido = new URLSearchParams({
    client_id: CLIENTE,
    redirect_uri: VOLTA,
    response_type: "code",
    scope: "ofertas:ler relatorios:ler",
    state: "abc",
    code_challenge: createHash("sha256").update(segredo).digest("base64url"),
    code_challenge_method: "S256",
    resource: MCP,
    ...mudar,
  });
  return rota(rotaGet, `${SITE}/api/auth/oauth2/authorize?${pedido}`, { headers: cabecalhos });
};
const trocar = (codigo: string, mudar: Record<string, string> = {}) =>
  rota(rotaPost, `${SITE}/api/auth/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: CLIENTE,
      code: codigo,
      redirect_uri: VOLTA,
      code_verifier: segredo,
      resource: MCP,
      ...mudar,
    }).toString(),
  });

/** Pede, autoriza e devolve o código que vai para o assistente. */
async function autorizar(email: string, papel: ContextoDeEmpresa["papel"]): Promise<string> {
  const cabecalhos = await entrarComo(email);
  const tela = new URL((await pedir(cabecalhos)).headers.get("location")!, SITE);
  expect(tela.pathname).toBe("/autorizar");
  const { url } = await obterAutenticacao().api.oauth2Consent({
    body: {
      accept: true,
      oauth_query: tela.search.slice(1),
      scope: permitidas(papel, tela.searchParams.get("scope")).map(({ valor }) => valor).join(" "),
    },
    headers: cabecalhos,
  });
  expect(url.startsWith(`${VOLTA}?`)).toBe(true);
  return new URL(url).searchParams.get("code")!;
}
async function acessoDe(email: string, papel: ContextoDeEmpresa["papel"]): Promise<string> {
  const resposta = await trocar(await autorizar(email, papel));
  const dados = (await resposta.json()) as { access_token: string; refresh_token?: string; expires_in: number };
  expect(resposta.status, JSON.stringify(dados)).toBe(200);
  expect(dados.refresh_token).toBeUndefined();
  expect(dados.expires_in).toBe(3600);
  return dados.access_token;
}

const chamar = (acesso: string | null, metodo: string, params: object = {}, cabecalhos: Record<string, string> = {}) =>
  atenderAssistente(
    new Request(MCP, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-11-25",
        ...(acesso && { authorization: `Bearer ${acesso}` }),
        ...cabecalhos,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: metodo, params }),
    }),
  );
type Resultado = { isError?: boolean; structuredContent?: Record<string, unknown>; content: { text: string }[] };
async function usar(acesso: string, ferramenta: string, argumentos: object = {}): Promise<Resultado> {
  const resposta = await chamar(acesso, "tools/call", { name: ferramenta, arguments: argumentos });
  const texto = await resposta.text();
  expect(resposta.status, texto).toBe(200);
  const mensagem = JSON.parse(texto.match(/\{.*\}/s)![0]) as { result?: Resultado };
  expect(mensagem.result, texto).toBeDefined();
  return mensagem.result!;
}

describe("autorização", () => {
  it("sem acesso, responde 401 e diz onde pedir", async () => {
    const resposta = await chamar(null, "tools/list");
    expect(resposta.status).toBe(401);
    expect(resposta.headers.get("www-authenticate")).toContain(`${SITE}/.well-known/oauth-protected-resource/mcp`);
    expect(await metadadosDoRecurso().json()).toMatchObject({ resource: MCP, authorization_servers: [`${SITE}/api/auth`] });
    expect(await (await metadadosDaAutorizacao()).json()).toMatchObject({
      issuer: `${SITE}/api/auth`,
      code_challenge_methods_supported: ["S256"],
      client_id_metadata_document_supported: true,
      grant_types_supported: ["authorization_code"],
    });
  });

  it("quem não entrou vai para a tela de entrada e volta ao mesmo pedido", async () => {
    const tela = new URL((await pedir(new Headers(), { prompt: "login" })).headers.get("location")!, SITE);
    expect(tela.pathname).toBe("/entrar");
    const volta = new URL(continuarAutorizacao(pedidoDeAutorizacao(Object.fromEntries(tela.searchParams)))!, SITE);
    expect(volta.pathname).toBe("/api/auth/oauth2/authorize");
    expect(volta.searchParams.get("state")).toBe("abc");
    expect(volta.searchParams.has("sig")).toBe(false);
    expect(volta.searchParams.get("prompt")).toBe("consent");
    const depois = await rota(rotaGet, volta.href, { headers: await entrarComo("rh@aurora.example") });
    expect(new URL(depois.headers.get("location")!, SITE).pathname).toBe("/autorizar");
    expect(continuarAutorizacao("")).toBeNull();
  });

  it("o código serve uma vez, só com o segredo de quem pediu", async () => {
    const codigo = await autorizar("rh@aurora.example", "rh");
    expect((await trocar(codigo, { code_verifier: randomBytes(32).toString("base64url") })).status).toBeGreaterThanOrEqual(400);
    const outro = await autorizar("rh@brisa.example", "rh");
    expect((await trocar(outro)).status).toBe(200);
    expect((await trocar(outro)).status).toBeGreaterThanOrEqual(400);
  });

  it("recusa endereço de volta desconhecido e acesso para outro serviço", async () => {
    const cabecalhos = await entrarComo("rh@aurora.example");
    const volta = (await pedir(cabecalhos, { redirect_uri: "https://golpe.example/volta" })).headers.get("location");
    expect(volta ?? "").not.toMatch(/^https:\/\/golpe\.example/);
    const outro = (await pedir(cabecalhos, { resource: "https://outro.example" })).headers.get("location");
    expect(outro).toContain("invalid_target");
  });

  it("pergunta de novo a cada pedido, mesmo para quem já autorizou", async () => {
    await autorizar("rh@aurora.example", "rh");
    const cabecalhos = await entrarComo("rh@aurora.example");
    for (const mudar of [{}, { prompt: "none" }] as Record<string, string>[]) {
      const tela = new URL((await pedir(cabecalhos, mudar)).headers.get("location")!, SITE);
      expect(tela.pathname).toBe("/autorizar");
    }
  });

  it("recusar não entrega código", async () => {
    const cabecalhos = await entrarComo("rh@aurora.example");
    const tela = new URL((await pedir(cabecalhos)).headers.get("location")!, SITE);
    const { url } = await obterAutenticacao().api.oauth2Consent({
      body: { accept: false, oauth_query: tela.search.slice(1) },
      headers: cabecalhos,
    });
    expect(new URL(url).searchParams.get("error")).toBe("access_denied");
    expect(new URL(url).searchParams.has("code")).toBe(false);
  });

  it("acesso adulterado e página de outro site são recusados", async () => {
    const acesso = await acessoDe("rh@aurora.example", "rh");
    const [cabeca, corpo, assinatura] = acesso.split(".") as [string, string, string];
    const dados = JSON.parse(Buffer.from(corpo, "base64url").toString()) as object;
    const trocado = Buffer.from(JSON.stringify({ ...dados, sub: BRISA.rh })).toString("base64url");
    expect((await chamar(`${cabeca}.${trocado}.${assinatura}`, "tools/list")).status).toBe(401);
    expect((await chamar("qualquer-coisa", "tools/list")).status).toBe(401);
    expect((await chamar(acesso, "tools/list", {}, { origin: "https://golpe.example" })).status).toBe(403);
    expect((await chamar(acesso, "tools/list")).status).toBe(200);
  });

  it("as rotas de entrada da biblioteca continuam fechadas", async () => {
    for (const caminho of ["sign-in/email-otp", "email-otp/send-verification-otp", "oauth2/register", "oauth2/consent", "update-user"]) {
      expect((await rota(rotaPost, `${SITE}/api/auth/${caminho}`, { method: "POST" })).status, caminho).toBe(404);
    }
    for (const caminho of ["get-session", "token", "oauth2/get-clients", "oauth2/userinfo"]) {
      expect((await rota(rotaGet, `${SITE}/api/auth/${caminho}`)).status, caminho).toBe(404);
    }
  });
});

describe("consultas", () => {
  it("só há duas ferramentas, e as duas são só de leitura", async () => {
    const acesso = await acessoDe("rh@aurora.example", "rh");
    const resposta = await chamar(acesso, "tools/list");
    const { result } = JSON.parse((await resposta.text()).match(/\{.*\}/s)![0]) as {
      result: { tools: { name: string; annotations: object }[] };
    };
    expect(result.tools.map(({ name }) => name).sort()).toEqual(["vantae_buscar_ofertas", "vantae_consultar_relatorio"]);
    for (const { annotations } of result.tools) expect(annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
  });

  it("o relatório é igual ao do painel e só da empresa de quem autorizou", async () => {
    await dono.query("UPDATE relatorio_mensal SET economia_centavos = 77700 WHERE empresa_id = $1", [BRISA.empresa]);
    const acesso = await acessoDe("rh@aurora.example", "rh");
    const { structuredContent } = await usar(acesso, "vantae_consultar_relatorio", { mes: "2026-12" });
    const painel = await buscarPainel(RH_AURORA as Extract<ContextoDeEmpresa, { papel: "rh" }>, "2026-12");
    expect(structuredContent).toEqual({
      mes: "2026-12",
      adesao: { elegiveis: 120, ativos: 63 },
      grupos: [{ categoria: "mercado", pessoas: 12, cupons_usados: 20, economia_centavos: 50000 }],
      economia_total_centavos: painel.total.economia,
    });
    const daBrisa = await usar(await acessoDe("rh@brisa.example", "rh"), "vantae_consultar_relatorio", { mes: "2026-12" });
    expect(daBrisa.structuredContent?.economia_total_centavos).toBe(77700);
  });

  it("não aceita empresa como parâmetro", async () => {
    const acesso = await acessoDe("rh@aurora.example", "rh");
    const resposta = await chamar(acesso, "tools/call", {
      name: "vantae_consultar_relatorio",
      arguments: { mes: "2026-12", empresa_id: BRISA.empresa },
    });
    const texto = await resposta.text();
    expect(texto).toMatch(/"isError":true|"error":/);
    expect(texto).not.toContain("economia_total_centavos");
  });

  it("mês aberto ou inexistente diz qual é o último disponível", async () => {
    const resultado = await usar(await acessoDe("rh@aurora.example", "rh"), "vantae_consultar_relatorio", { mes: "2027-01" });
    expect(resultado.isError).toBe(true);
    expect(resultado.content[0]!.text).toContain("2026-12");
  });

  it("funcionário busca promoções, mas recebe 403 no relatório", async () => {
    const acesso = await acessoDe("pessoa@aurora.example", "colaborador");
    const { structuredContent } = await usar(acesso, "vantae_buscar_ofertas", { categoria: "mercado" });
    expect(structuredContent).toMatchObject({ total: 1, tem_mais: false, ofertas: [{ marca: "Mercado Exemplo", desconto_percentual: 10 }] });
    const recusa = await chamar(acesso, "tools/call", { name: "vantae_consultar_relatorio", arguments: { mes: "2026-12" } });
    expect(recusa.status).toBe(403);
    expect(recusa.headers.get("www-authenticate")).toContain("insufficient_scope");
  });

  it("filtro sem resultado sugere tirar um filtro", async () => {
    const { structuredContent } = await usar(await acessoDe("rh@aurora.example", "rh"), "vantae_buscar_ofertas", { categoria: "moda" });
    expect(structuredContent).toMatchObject({ ofertas: [], total: 0, sugestao: expect.stringContaining("Tente tirar") });
  });

  it("nenhuma resposta traz e-mail, id de pessoa ou código de cupom", async () => {
    const acesso = await acessoDe("rh@aurora.example", "rh");
    const respostas = JSON.stringify([
      await usar(acesso, "vantae_buscar_ofertas"),
      await usar(acesso, "vantae_consultar_relatorio", { mes: "2026-12" }),
    ]);
    expect(respostas).not.toMatch(/@|TESTEAurora|TESTEBrisa/);
    for (const id of [...Object.values(AURORA), ...Object.values(BRISA)]) expect(respostas).not.toContain(id);
  });

  it("desligamento, suspensão da empresa e perda do aceite cortam o acesso na hora", async () => {
    const acesso = await acessoDe("pessoa@aurora.example", "colaborador");
    await usar(acesso, "vantae_buscar_ofertas");
    await dono.query("UPDATE colaborador SET situacao = 'convidado', termos_aceitos_em = NULL, termos_versao = NULL WHERE id = $1", [AURORA.colaborador]);
    expect((await chamar(acesso, "tools/list")).status).toBe(401);
    await dono.query("UPDATE colaborador SET situacao = 'desligado' WHERE id = $1", [AURORA.colaborador]);
    expect((await chamar(acesso, "tools/list")).status).toBe(401);
    const doRh = await acessoDe("rh@aurora.example", "rh");
    await dono.query("UPDATE empresa SET situacao = 'suspensa' WHERE id = $1", [AURORA.empresa]);
    expect((await chamar(doRh, "tools/list")).status).toBe(401);
  });

  it("sair do Vantaê corta também o acesso do assistente, só o daquela pessoa", async () => {
    const acesso = await acessoDe("rh@aurora.example", "rh");
    const deOutra = await acessoDe("rh@brisa.example", "rh");
    expect((await chamar(acesso, "tools/list")).status).toBe(200);
    await dono.query("DELETE FROM sessao WHERE usuario_id = $1", [AURORA.rh]);
    expect((await chamar(acesso, "tools/list")).status).toBe(401);
    expect((await chamar(deOutra, "tools/list")).status).toBe(200);
  });

  it("caractere nulo e falha do banco não mostram mensagem interna", async () => {
    const acesso = await acessoDe("rh@aurora.example", "rh");
    expect((await usar(acesso, "vantae_buscar_ofertas", { cidade: "\0" })).isError).toBeFalsy();
    await dono.query("ALTER TABLE oferta RENAME TO oferta_fora");
    try {
      const { isError, content } = await usar(acesso, "vantae_buscar_ofertas");
      expect(isError).toBe(true);
      expect(content[0]!.text).toBe("Não foi possível consultar agora. Tente de novo.");
    } finally {
      await dono.query("ALTER TABLE oferta_fora RENAME TO oferta");
    }
  });

  it("cada consulta fica no registro de auditoria", async () => {
    const acesso = await acessoDe("rh@aurora.example", "rh");
    await usar(acesso, "vantae_buscar_ofertas");
    await usar(acesso, "vantae_consultar_relatorio", { mes: "2026-12" });
    const { rows } = await dono.query("SELECT empresa_id, ator, acao FROM registro_auditoria WHERE acao LIKE 'assistente.%' ORDER BY id");
    expect(rows).toEqual([
      { empresa_id: AURORA.empresa, ator: `rh:${AURORA.rh}`, acao: "assistente.promocoes" },
      { empresa_id: AURORA.empresa, ator: `rh:${AURORA.rh}`, acao: "assistente.relatorio" },
    ]);
  });
});
