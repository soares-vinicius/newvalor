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
