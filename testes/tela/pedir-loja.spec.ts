import { expect, test } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

test("a pessoa pede uma loja que não achou, a equipe vê o total e a pessoa retira", async ({ page, browser }) => {
  const loja = `Doceria ${Date.now() % 1_000_000}`;
  await entrar(page, "ana@aurora.example");
  await page.goto("/clube");
  await page.getByLabel("Buscar").fill(loja);
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page.getByText("Nenhuma promoção com este filtro.")).toBeVisible();
  await page.getByRole("link", { name: "Quero esta loja aqui" }).click();
  await expect(page.getByLabel("Nome da loja")).toHaveValue(loja);

  await page.getByLabel("Cidade").fill("Lugar Nenhum");
  await page.getByRole("button", { name: "Quero esta loja aqui" }).click();
  await expect(page.getByText("Não encontramos esta cidade.")).toBeVisible();
  await expect(page.getByLabel("Cidade")).toBeFocused();
  await expect(page.getByLabel("Nome da loja")).toHaveValue(loja);
  await page.getByLabel("Cidade").fill("Santos");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toContainText("Pedido feito.");
  await expect(page.getByLabel("Nome da loja")).toHaveValue("");
  const meu = page.getByRole("region", { name: "Seus pedidos" }).getByRole("listitem").filter({ hasText: loja });
  await expect(meu).toContainText("Santos");
  await semRolagemLateral(page);

  const equipe = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await entrar(equipe, "admin@vantae.example");
  await equipe.goto("/admin/marcas");
  await equipe.getByRole("link", { name: "Ver as lojas mais pedidas pelos funcionários" }).click();
  const naLista = equipe.getByRole("listitem").filter({ hasText: loja });
  await expect(naLista).toContainText("1 pessoa pediu");
  await expect(naLista).not.toContainText("ana@");
  await semRolagemLateral(equipe);

  await meu.getByRole("button", { name: `Retirar pedido: ${loja}, Santos` }).click();
  await expect(meu).toHaveCount(0);
  await equipe.reload();
  await expect(naLista).toHaveCount(0);
});

test("RH e Parceiro não abrem os pedidos", async ({ page, browser }) => {
  await entrar(page, "rh@aurora.example");
  await expect(page.getByRole("link", { name: "Quero esta loja aqui" })).toHaveCount(0);
  const parceiro = await (await browser.newContext()).newPage();
  await entrar(parceiro, "parceiro@cantina.example");
  for (const pagina of [page, parceiro]) {
    for (const alheia of ["/clube/pedir-loja", "/admin/marcas/pedidos"]) {
      expect((await pagina.goto(alheia))?.status(), alheia).toBe(404);
    }
  }
});
