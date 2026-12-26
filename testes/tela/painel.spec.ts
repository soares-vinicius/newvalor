import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

test("o RH vê os números gerais do último mês fechado e troca de mês pelo teclado", async ({ page }) => {
  await entrar(page, "rh@aurora.example");
  await page.getByRole("link", { name: "Painel" }).click();
  await expect(page.getByRole("heading", { name: "Painel" })).toBeVisible();
  await expect(page.getByText("78 de 120 pessoas ativaram a conta.")).toBeVisible();
  await expect(page.getByText(/^R\$\s3\.411,80$/)).toBeVisible();
  await expect(page.getByRole("row", { name: /Demais categorias/ })).toContainText("19");
  await semRolagemLateral(page);
  // Em 390 px, a tabela aparece inteira.
  const tabela = page.getByRole("region", { name: "Economia por categoria" });
  expect(await tabela.evaluate((regiao) => regiao.scrollWidth - regiao.clientWidth)).toBe(0);
  // Em tela mais estreita, ou com zoom alto, só a tabela rola.
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.setViewportSize({ width: 390, height: 844 });

  const [arquivo] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: /^Baixar relatório de / }).press("Enter"),
  ]);
  expect(arquivo.suggestedFilename()).toMatch(/^relatorio-\d{4}-\d{2}\.csv$/);
  const conteudo = await readFile(await arquivo.path(), "utf8");
  expect(conteudo).toContain("Contas ativadas;78");
  expect(conteudo).toContain("Alimentação;52;131;1683,50");
  expect(conteudo).toContain("Total;;204;3411,80");

  const meses = page.getByRole("navigation", { name: "Meses fechados" }).getByRole("link");
  await expect(meses).toHaveCount(2);
  await meses.nth(1).press("Enter");
  await expect(page.getByText("63 de 120 pessoas ativaram a conta.")).toBeVisible();
  await expect(meses.nth(1)).toHaveAttribute("aria-current", "page");
});

test("funcionário e Parceiro não abrem o painel", async ({ page, browser }) => {
  await entrar(page, "ana@aurora.example");
  expect((await page.goto("/rh/painel"))?.status()).toBe(404);
  const parceiro = await (await browser.newContext()).newPage();
  await entrar(parceiro, "parceiro@cantina.example");
  expect((await parceiro.goto("/rh/painel"))?.status()).toBe(404);
});
