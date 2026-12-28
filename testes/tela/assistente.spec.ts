import { createHash, randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { mensagensPara, codigoNovo, entrar, naVezDe, semRolagemLateral } from "./apoio";

process.loadEnvFile(".env.local");
const MCP = `${process.env.SITE_URL}/mcp`;
const VOLTA = "https://assistente.example/volta";
const CLIENTE = `teste-${randomBytes(4).toString("hex")}`;
const segredo = randomBytes(32).toString("base64url");

// Um assistente real publica um documento na internet. Aqui, o cadastro vai direto para o banco.
test.beforeAll(async ({ request }) => {
  await request.get("/.well-known/oauth-authorization-server/api/auth"); // liga a biblioteca, que grava o endereço do MCP
  const banco = new pg.Client({ connectionString: process.env.BANCO_URL_DONO });
  await banco.connect();
  await banco.query(
    `INSERT INTO "oauthClient" ("clientId", name, "redirectUris", scopes, "grantTypes", "responseTypes", "tokenEndpointAuthMethod", "requirePKCE", "applicationType")
     VALUES ($1, 'Assistente de teste', $2, '["ofertas:ler","relatorios:ler"]', '["authorization_code"]', '["code"]', 'none', true, 'web')`,
    [CLIENTE, JSON.stringify([VOLTA])],
  );
  await banco.query('INSERT INTO "oauthClientResource" ("clientId", "resourceId") VALUES ($1, $2)', [CLIENTE, MCP]);
  await banco.end();
});

const pedido = `/api/auth/oauth2/authorize?${new URLSearchParams({
  client_id: CLIENTE,
  redirect_uri: VOLTA,
  response_type: "code",
  scope: "ofertas:ler relatorios:ler",
  state: "abc",
  code_challenge: createHash("sha256").update(segredo).digest("base64url"),
  code_challenge_method: "S256",
  resource: MCP,
})}`;

async function esperarVolta(page: Page, agir: () => Promise<void>): Promise<URL> {
  await page.route("https://assistente.example/**", (rota) => rota.fulfill({ body: "ok" }));
  await agir();
  await page.waitForURL(`${VOLTA}?**`);
  return new URL(page.url());
}

test("o RH entra, autoriza pelo teclado, e o assistente lê o relatório", async ({ page, request }) => {
  const email = "rh@aurora.example";
  await page.goto(pedido);
  await expect(page.getByText("Um assistente de IA pediu acesso.")).toBeVisible();
  await naVezDe(email, async () => {
    const jaHavia = (await mensagensPara(email)).length;
    await page.getByLabel("E-mail").fill(email);
    await page.getByRole("button", { name: "Receber código" }).click();
    await page.getByLabel("Código").fill(await codigoNovo(email, jaHavia));
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("heading", { name: "Autorizar o assistente?" })).toBeVisible();
  });
  await expect(page.getByText("Assistente de teste")).toBeVisible();
  await expect(page.getByText("assistente.example", { exact: true })).toBeVisible();
  await expect(page.getByRole("listitem")).toHaveCount(2);
  await semRolagemLateral(page);

  const volta = await esperarVolta(page, () => page.getByRole("button", { name: "Autorizar", exact: true }).press("Enter"));
  expect(volta.searchParams.get("state")).toBe("abc");
  const troca = await request.post("/api/auth/oauth2/token", {
    form: {
      grant_type: "authorization_code",
      client_id: CLIENTE,
      code: volta.searchParams.get("code")!,
      redirect_uri: VOLTA,
      code_verifier: segredo,
      resource: MCP,
    },
  });
  expect(troca.status(), await troca.text()).toBe(200);
  const { access_token } = (await troca.json()) as { access_token: string };
  const resposta = await request.post("/mcp", {
    headers: {
      authorization: `Bearer ${access_token}`,
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
    },
    data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "nexo_buscar_ofertas", arguments: {} } },
  });
  expect(resposta.status()).toBe(200);
  expect(await resposta.text()).toContain("15% no almoço");
});

test("o funcionário só pode liberar as promoções e pode recusar", async ({ page }) => {
  await entrar(page, "ana@aurora.example");
  await page.getByRole("link", { name: "Perfil" }).click();
  await page.getByRole("link", { name: "Ligar um assistente de IA" }).click();
  await expect(page.getByText(MCP)).toBeVisible();
  await semRolagemLateral(page);
  await page.goto(pedido);
  await expect(page.getByRole("listitem")).toHaveText(["Procurar as promoções do clube"]);
  const volta = await esperarVolta(page, () => page.getByRole("button", { name: "Não autorizar" }).click());
  expect(volta.searchParams.get("error")).toBe("access_denied");
});

test("o Parceiro não liga assistente, e um pedido inventado não abre a tela", async ({ page, browser }) => {
  await entrar(page, "parceiro@cantina.example");
  await page.goto(pedido);
  await expect(page.getByRole("heading", { name: "Este perfil não usa assistente" })).toBeVisible();
  const rh = await (await browser.newContext()).newPage();
  await entrar(rh, "rh@aurora.example");
  await rh.goto("/autorizar?client_id=inventado&sig=x");
  await expect(rh.getByRole("heading", { name: "Pedido inválido" })).toBeVisible();

  // Um destino falso na frente do verdadeiro não chega a aparecer.
  await rh.goto(pedido);
  await expect(rh.getByRole("heading", { name: "Autorizar o assistente?" })).toBeVisible();
  await rh.goto(rh.url().replace("?", "?redirect_uri=https%3A%2F%2Fconfiavel.example%2F&"));
  await expect(rh.getByRole("heading", { name: "Pedido inválido" })).toBeVisible();
});
