import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function ultimoCodigo(email: string): Promise<string> {
  let codigo = "";
  await expect(async () => {
    const linhas = (await readFile(".emails/caixa.jsonl", "utf8")).trim().split("\n");
    const mensagens = linhas.map((linha) => JSON.parse(linha) as { para: string; assunto: string });
    codigo = mensagens.filter(({ para }) => para === email).at(-1)?.assunto.match(/\d{6}/)?.[0] ?? "";
    expect(codigo).not.toBe("");
  }).toPass({ timeout: 5000 });
  return codigo;
}

async function semRolagemLateral(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
}

test("a pessoa entra e sai usando só o teclado", async ({ page }) => {
  await page.goto("/entrar");
  await semRolagemLateral(page);
  await page.keyboard.press("Tab"); // nome do produto
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("E-mail")).toBeFocused();
  await page.keyboard.type("ana@aurora.example");
  await page.keyboard.press("Enter");

  await expect(page.getByRole("heading", { name: "Digite o código" })).toBeVisible();
  await expect(page.getByLabel("Código")).toBeFocused();
  await semRolagemLateral(page);

  await page.keyboard.type("12");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toContainText("O código não confere");
  await expect(page.getByLabel("Código")).toBeFocused();

  await page.getByLabel("Código").fill(await ultimoCodigo("ana@aurora.example"));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Você entrou pela Empresa Aurora" })).toBeVisible();
  await semRolagemLateral(page);

  await page.goto("/entrar");
  await expect(page).toHaveURL(/\/clube$/);
  await page.getByRole("button", { name: "Sair" }).press("Enter");
  await expect(page).toHaveURL(/\/entrar$/);
  await page.goto("/clube");
  await expect(page).toHaveURL(/\/entrar$/);
});

test("um e-mail desconhecido vê a mesma tela", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(`ninguem${Date.now()}@aurora.example`);
  await page.getByRole("button", { name: "Receber código" }).click();
  await expect(page.getByText("estiver cadastrado, você receberá um código")).toBeVisible();
});

test("um e-mail inválido recebe orientação e mantém o texto digitado", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill("ana@");
  await page.getByRole("button", { name: "Receber código" }).click();
  await expect(page.getByRole("status")).toContainText("Confira o e-mail");
  await expect(page.getByLabel("E-mail")).toHaveValue("ana@");
});
