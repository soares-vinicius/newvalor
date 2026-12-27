import { expect, test } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

test("a pessoa gera o cupom pelo teclado e o reencontra depois", async ({ page }) => {
  await entrar(page, "ana@aurora.example");
  await page.getByRole("link", { name: "10% nas compras do mês" }).click();
  await page.getByRole("button", { name: "Gerar cupom" }).press("Enter");

  await expect(page.getByRole("heading", { name: "Meus cupons" })).toBeVisible();
  const cupom = page.getByRole("listitem").filter({ hasText: "10% nas compras do mês" });
  const codigo = cupom.getByText(/^([0-9A-F]{4}-){2}[0-9A-F]{4}$/);
  await expect(codigo).toBeVisible();
  await expect(cupom.getByRole("img", { name: "QR code do cupom: 10% nas compras do mês" })).toBeVisible();
  const primeiro = await codigo.innerText();
  await expect(cupom).toContainText("Use até");
  await semRolagemLateral(page);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await cupom.getByRole("button", { name: "Copiar código" }).press("Enter");
  await expect(cupom.getByText("Código copiado.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(primeiro);
  await cupom.getByText("Onde usar: 1 loja").press("Enter");
  await expect(cupom.getByText("Praia, Santos")).toBeVisible();

  await page.getByRole("link", { name: "Ver promoções" }).click();
  // A promoção continua na lista, com a etiqueta.
  await expect(page.getByRole("listitem").filter({ hasText: "10% nas compras do mês" })).toContainText("Ativado");
  await page.getByRole("link", { name: "10% nas compras do mês" }).click();
  await expect(page.getByRole("button", { name: "Gerar cupom" })).toHaveCount(0);
  await expect(page.getByText("Ativado")).toBeVisible();
  await page.getByRole("link", { name: "Ver meu cupom" }).click();
  await expect(codigo).toHaveText(primeiro);
});

test("o RH não tem botão nem página de cupom", async ({ page }) => {
  await entrar(page, "rh@aurora.example");
  await page.getByRole("link", { name: "15% no almoço" }).click();
  await expect(page.getByText("Só os funcionários geram cupons.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Gerar cupom" })).toHaveCount(0);
  expect((await page.goto("/clube/cupons"))?.status()).toBe(404);
});
