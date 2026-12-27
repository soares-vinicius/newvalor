import { expect, test } from "@playwright/test";
import { entrar, mensagensPara, semRolagemLateral } from "./apoio";

test("a equipe convida o Parceiro, ele cadastra uma loja, e inativar a marca corta o acesso", async ({ page, browser }) => {
  const marca = `Padaria ${Date.now()}`;
  const email = `${marca.toLowerCase().replace(" ", "-")}@padaria.example`;
  await entrar(page, "admin@vantae.example");
  await page.getByRole("link", { name: "Marcas" }).click();

  await page.getByLabel("Nome da marca").fill("cantina exemplo");
  await page.getByLabel("CNPJ").fill("11.222.333/0001-81");
  await page.getByLabel("E-mail do Parceiro").fill("sem-arroba");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Confira o e-mail.")).toBeVisible();
  await expect(page.getByLabel("E-mail do Parceiro")).toBeFocused();
  await page.getByLabel("E-mail do Parceiro").fill(email);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Já existe uma marca com este nome.")).toBeVisible();

  await page.getByLabel("Nome da marca").fill(marca);
  await page.keyboard.press("Enter");
  await expect(page.getByText(`Convite enviado para ${email}`)).toBeVisible();
  await semRolagemLateral(page);
  expect(await mensagensPara(email)).toHaveLength(1);

  const outroAparelho = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const parceiro = await outroAparelho.newPage();
  await entrar(parceiro, email);
  await expect(parceiro.getByRole("heading", { name: marca })).toBeVisible();
  await parceiro.getByLabel("Nome da loja").fill("Centro");
  await parceiro.getByLabel("Cidade").fill("São Paulo");
  await parceiro.keyboard.press("Enter");
  await expect(parceiro.getByText("Código da loja Centro:")).toBeVisible();
  const codigo = await parceiro.getByText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/).innerText();
  await semRolagemLateral(parceiro);

  const trocar = parceiro.getByRole("button", { name: "Trocar código da loja Centro" });
  await trocar.press("Enter");
  await parceiro.getByRole("button", { name: "Manter o atual" }).press("Enter");
  await expect(trocar).toBeFocused();
  await trocar.press("Enter");
  await parceiro.keyboard.press("Enter");
  // Sobra um só código na tela, e não é o antigo.
  await expect(parceiro.getByText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/)).not.toHaveText(codigo);
  await expect(parceiro.getByRole("listitem").getByRole("status")).toBeFocused();

  await parceiro.reload();
  await expect(parceiro.getByRole("heading", { name: "Centro" })).toBeVisible();
  await expect(parceiro.getByText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/)).toHaveCount(0);
  await expect(trocar).toBeVisible();
  for (const alheia of ["/admin/marcas", "/admin/empresas", "/rh/colaboradores"]) {
    expect((await parceiro.goto(alheia))?.status(), alheia).toBe(404);
  }

  await page.getByRole("button", { name: `Inativar: ${marca}` }).click();
  await expect(page.getByRole("button", { name: `Reativar: ${marca}` })).toBeVisible();
  await parceiro.goto("/parceiro");
  await expect(parceiro).toHaveURL(/\/entrar$/);
  await outroAparelho.close();
});

test("RH e funcionário não abrem a área do Parceiro", async ({ page }) => {
  await entrar(page, "rh@aurora.example");
  expect((await page.goto("/parceiro"))?.status()).toBe(404);
  expect((await page.goto("/admin/marcas"))?.status()).toBe(404);
});
