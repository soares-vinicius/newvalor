import { expect, test } from "@playwright/test";
import { NOME_PRODUTO } from "../../src/config/produto";

test("a página inicial apresenta o clube em português", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(new RegExp(NOME_PRODUTO));
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Marcas, empresas e pessoas são fictícias")).toBeVisible();
});

test("a página cabe em 390 px, sem rolagem lateral", async ({ page }) => {
  await page.goto("/");
  const larguras = await page.evaluate(() => ({
    conteudo: document.documentElement.scrollWidth,
    tela: window.innerWidth,
  }));
  expect(larguras.tela).toBe(390);
  expect(larguras.conteudo).toBeLessThanOrEqual(larguras.tela);
});

test("o simulador só multiplica os valores escolhidos", async ({ page }) => {
  await page.goto("/");
  const simulador = page.locator("#simulador");
  // 200 pessoas, 2 cupons por mês, R$ 15 cada: R$ 72.000 por ano.
  await expect(simulador.getByRole("status")).toContainText(/R\$\s72\.000,00.*R\$\s30,00/);
  await simulador.getByLabel("Colaboradores").fill("400");
  await expect(simulador.getByRole("status")).toContainText(/R\$\s144\.000,00.*R\$\s30,00/);
});

test("as perguntas abrem ao toque", async ({ page }) => {
  await page.goto("/");
  const resposta = page.getByText("os cupons que a pessoa não usou são cancelados");
  await expect(resposta).toBeHidden();
  await page.getByText("O que acontece quando alguém é desligado?").click();
  await expect(resposta).toBeVisible();
});

test("a página inicial não anuncia números que o projeto não tem", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).not.toContainText(/\+\s?\d+ (empresas|marcas)|% de satisfação|em engajamento/i);
});
