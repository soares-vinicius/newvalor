import { expect, test } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

test("o Início mostra a economia, os maiores descontos e leva ao Explorar já filtrado", async ({ page }) => {
  await entrar(page, "ana@aurora.example");
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(page.getByText("Você já economizou")).toBeVisible();
  await semRolagemLateral(page);

  const selos = await page.getByRole("region", { name: "Maiores descontos" }).getByText(/^\d+% de desconto$/).allTextContents();
  const descontos = selos.map((texto) => parseInt(texto));
  expect(descontos.length).toBeGreaterThan(1);
  expect(descontos).toEqual(descontos.toSorted((a, b) => b - a));

  await page.getByRole("navigation", { name: "Categorias" }).getByRole("link", { name: "Alimentação" }).click();
  await expect(page).toHaveURL(/\/clube\?categoria=alimentacao$/);
  await expect(page.getByRole("heading", { level: 1, name: "Explorar" })).toBeVisible();

  await page.getByRole("link", { name: "Início" }).click();
  await page.getByRole("searchbox", { name: "Buscar promoção ou loja" }).fill("almoço");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/clube\?busca=almo/);
  await expect(page.getByRole("link", { name: "15% no almoço" })).toBeVisible();
});

test("o RH não tem Início: segue para as promoções", async ({ page }) => {
  await entrar(page, "rh@aurora.example");
  await page.goto("/inicio");
  await expect(page).toHaveURL(/\/clube$/);
});
