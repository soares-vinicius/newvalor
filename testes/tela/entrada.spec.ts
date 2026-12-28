import { expect, test } from "@playwright/test";
import { codigoNovo, mensagensPara, naVezDe, semRolagemLateral } from "./apoio";

test("a pessoa entra e sai usando só o teclado", async ({ page }) => {
  await naVezDe("ana@aurora.example", async () => {
    const jaHavia = (await mensagensPara("ana@aurora.example")).length;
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

    await page.getByLabel("Código").fill(await codigoNovo("ana@aurora.example", jaHavia));
    await page.keyboard.press("Enter");
    await expect(page.getByText("Você entrou pela Empresa Aurora")).toBeVisible();
    await semRolagemLateral(page);
  });

  await page.goto("/entrar");
  await expect(page).toHaveURL(/\/inicio$/);
  await page.getByRole("button", { name: "Sair" }).press("Enter");
  await expect(page).toHaveURL(/\/entrar$/);
  await page.goto("/inicio");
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
