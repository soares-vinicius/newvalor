import { expect, test, type Page } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

const SANTOS = { latitude: -23.9608, longitude: -46.3336 };
const MANAUS = { latitude: -3.119, longitude: -60.0217 };

const daCantina = (page: Page) => page.getByRole("listitem").filter({ hasText: "15% no almoço" });
const doMercado = (page: Page) => page.getByRole("listitem").filter({ hasText: "10% nas compras do mês" });
const botao = (page: Page) => page.getByRole("button", { name: "Próximo a mim" });

test("mostra só as promoções próximas, e a posição não sai do aparelho", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(SANTOS);
  await entrar(page, "ana@aurora.example");
  const enviados: string[] = [];
  page.on("request", (pedido) => enviados.push(decodeURIComponent(pedido.url()) + (pedido.postData() ?? "")));

  await botao(page).press("Enter");
  await expect(page).toHaveURL(/perto=Santos/);
  await expect(page.getByText("perto de você: Santos")).toBeVisible();
  await expect(doMercado(page)).toBeVisible();
  await expect(daCantina(page)).toHaveCount(0);
  await expect(botao(page)).toHaveAttribute("aria-pressed", "true");
  await semRolagemLateral(page);
  expect(enviados.length).toBeGreaterThan(0);
  expect(enviados.filter((enviado) => enviado.includes("23.96") || enviado.includes("46.33"))).toEqual([]);

  // A categoria se soma ao filtro.
  await page.getByRole("navigation", { name: "Categorias" }).getByRole("link", { name: "Alimentação" }).click();
  await page.getByRole("link", { name: "Todas as categorias perto de você" }).click();
  await expect(doMercado(page)).toBeVisible();

  await botao(page).click();
  await expect(daCantina(page)).toBeVisible();
  await expect(botao(page)).toHaveAttribute("aria-pressed", "false");
});

test("longe de tudo, oferece a cidade mais próxima", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(MANAUS);
  await entrar(page, "ana@aurora.example");
  await botao(page).click();
  await expect(page.getByText("Nenhuma promoção a até 50 km.")).toBeVisible();
  await semRolagemLateral(page);
  await page.getByRole("link", { name: /^ver em / }).click();
  await expect(page).toHaveURL(/cidade=/);
});

test("sem permissão, explica e a lista de cidades continua valendo", async ({ page }) => {
  await entrar(page, "ana@aurora.example");
  await botao(page).click();
  await expect(page.getByText("Sem permissão para usar a localização.")).toBeVisible();
  await expect(daCantina(page)).toBeVisible();
  await semRolagemLateral(page);
});
