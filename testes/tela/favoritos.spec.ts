import { expect, test, type Page } from "@playwright/test";
import { entrar, naVezDe, semRolagemLateral } from "./apoio";

const daCantina = (page: Page) => page.getByRole("listitem").filter({ hasText: "15% no almoço" });
const coracao = (page: Page) => daCantina(page).getByRole("button", { name: "Promoção favorita: 15% no almoço" });

test("a pessoa favorita a promoção e a loja, liga o aviso e recebe a novidade", async ({ page, browser }) => {
  test.slow(); // passa pelo Parceiro e pela equipe
  await entrar(page, "ana@aurora.example");
  await page.goto("/clube");
  // As contas de exemplo são poucas: os favoritos da Ana ficam só com este teste.
  await naVezDe("favoritos", async () => {
    await expect(coracao(page)).toHaveAttribute("aria-pressed", "false");
    await coracao(page).press("Enter");
    await expect(coracao(page)).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(/\/clube$/);
    await page.reload();
    await expect(coracao(page)).toHaveAttribute("aria-pressed", "true");

    await page.getByRole("link", { name: "15% no almoço" }).click();
    await expect(page.getByRole("button", { name: /^Avisar/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Loja favorita: Cantina Exemplo" }).click();
    await page.getByRole("button", { name: "Avisar de promoções novas: Cantina Exemplo" }).click();
    await expect(page.getByRole("button", { name: /^Avisar/ })).toHaveAttribute("aria-pressed", "true");
    await semRolagemLateral(page);

    const titulo = `Sobremesa grátis ${Date.now()}`;
    const parceiro = await (await browser.newContext()).newPage();
    await entrar(parceiro, "parceiro@cantina.example");
    await parceiro.goto("/parceiro/promocoes/nova");
    await parceiro.getByLabel("Nome da promoção").fill(titulo);
    await parceiro.getByLabel("Categoria").selectOption("Alimentação");
    await parceiro.getByLabel("Desconto em %").fill("50");
    await parceiro.getByLabel("Vale até o dia").fill("2099-12-31");
    await parceiro.getByLabel("Total de cupons").fill("100");
    await parceiro.getByLabel("Cupons por pessoa").fill("1");
    await parceiro.getByRole("checkbox").first().check();
    await parceiro.getByRole("button", { name: "Enviar para aprovação" }).click();
    await expect(parceiro.getByRole("listitem").filter({ hasText: titulo })).toContainText("Em análise");
    const equipe = await (await browser.newContext()).newPage();
    await entrar(equipe, "admin@vantae.example");
    await equipe.goto("/admin/promocoes");
    await equipe.getByRole("button", { name: `Aprovar: ${titulo}` }).click();
    await expect(equipe.getByRole("listitem").filter({ hasText: titulo })).toHaveCount(0);

    await page.goto("/inicio");
    await expect(page.getByText("nas suas lojas favoritas.")).toBeVisible();
    await page.getByRole("link", { name: "Ver novidades" }).click();
    const novas = page.getByRole("region", { name: /^Novas nas suas lojas/ });
    await expect(novas.getByRole("link", { name: titulo })).toBeVisible();
    await expect(page.getByRole("region", { name: "Promoções" }).getByRole("link", { name: "15% no almoço" })).toBeVisible();
    await semRolagemLateral(page);
    await page.getByRole("button", { name: "Marcar como vistas" }).click();
    await expect(novas).toHaveCount(0);

    // Desfaz tudo pela própria página.
    await coracao(page).click();
    await expect(daCantina(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Loja favorita: Cantina Exemplo" }).click();
    await expect(page.getByText("Abra uma promoção e toque em")).toBeVisible();
    await page.goto("/inicio");
    await expect(page.getByText("nas suas lojas favoritas.")).toHaveCount(0);

    await parceiro.goto("/parceiro/promocoes");
    await parceiro.getByRole("listitem").filter({ hasText: titulo }).getByRole("button", { name: "Pausar" }).click();
    await expect(parceiro.getByRole("listitem").filter({ hasText: titulo })).toContainText("Pausada");
  });
});

test("sem conexão, o coração volta e a tela explica", async ({ page, context }) => {
  await entrar(page, "ana@aurora.example");
  await page.goto("/clube");
  const doMercado = page.getByRole("listitem").filter({ hasText: "10% nas compras do mês" });
  await context.setOffline(true);
  await doMercado.getByRole("button", { name: /^Promoção favorita/ }).click();
  await expect(doMercado.getByText("Não deu para salvar.")).toBeVisible();
  await expect(doMercado.getByRole("button", { name: /^Promoção favorita/ })).toHaveAttribute("aria-pressed", "false");
});

test("o RH vê as promoções sem o coração e não abre os favoritos", async ({ page }) => {
  await entrar(page, "rh@aurora.example");
  await expect(daCantina(page)).toBeVisible();
  await expect(page.getByRole("button", { name: /favorita/ })).toHaveCount(0);
  expect((await page.goto("/clube/favoritos"))?.status()).toBe(404);
});
