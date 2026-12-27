import { expect, test } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

test("as regras cabem na tela do celular sem rolar, mesmo com nome longo e muitas lojas", async ({ page, browser }) => {
  test.slow(); // cadastra várias lojas pela tela
  const agora = Date.now();
  const marca = `Rede ${agora}`;
  const titulo = `Desconto em todas as compras de produtos selecionados da linha de cozinha e banho ${agora}`;

  const equipe = await (await browser.newContext()).newPage();
  await entrar(equipe, "admin@vantae.example");
  await equipe.goto("/admin/marcas");
  await equipe.getByLabel("Nome da marca").fill(marca);
  await equipe.getByLabel("CNPJ").fill("11.222.333/0001-81");
  await equipe.getByLabel("E-mail do Parceiro").fill(`rede-${agora}@rede.example`);
  await equipe.keyboard.press("Enter");
  await expect(equipe.getByText("Convite enviado")).toBeVisible();

  const parceiro = await (await browser.newContext()).newPage();
  await entrar(parceiro, `rede-${agora}@rede.example`);
  for (const bairro of ["Avenida Principal", "Bairro Novo", "Centro Histórico", "Distrito Sul", "Estação"]) {
    await parceiro.getByLabel("Nome da loja").fill(`Shopping ${bairro}`);
    await parceiro.getByLabel("Cidade").fill("São José do Rio Preto");
    await parceiro.keyboard.press("Enter");
    await expect(parceiro.getByText(`Código da loja Shopping ${bairro}:`)).toBeVisible();
  }
  await parceiro.goto("/parceiro/promocoes/nova");
  await parceiro.getByLabel("Nome da promoção").fill(titulo);
  await parceiro.getByLabel("Categoria").selectOption("Casa e construção");
  await parceiro.getByLabel("Desconto em %").fill("25");
  await parceiro.getByLabel("Vale até o dia").fill("2099-12-31");
  await parceiro.getByLabel("Total de cupons").fill("100");
  await parceiro.getByLabel("Cupons por pessoa").fill("2");
  for (const loja of await parceiro.getByRole("checkbox").all()) await loja.check();
  await parceiro.getByRole("button", { name: "Enviar para aprovação" }).click();
  await expect(parceiro.getByText("Em análise")).toBeVisible();

  await equipe.goto("/admin/promocoes");
  await equipe.getByRole("button", { name: `Aprovar: ${titulo}` }).click();
  await expect(equipe.getByRole("listitem").filter({ hasText: titulo })).toHaveCount(0);

  // 664 px é o que sobra em um celular de 844 px com as barras do navegador.
  await page.setViewportSize({ width: 390, height: 664 });
  await entrar(page, "ana@aurora.example");
  await page.getByRole("link", { name: titulo }).click();
  await expect(page.getByRole("heading", { name: titulo })).toBeVisible();
  for (const regra of ["25%", "31/12/2099", "2 usos por pessoa", "Shopping Avenida Principal, São José do Rio Preto", "Mais 2 lojas"]) {
    await expect(page.getByText(regra, { exact: true }), regra).toBeInViewport({ ratio: 1 });
  }
  // A barra fixa do menu não pode cobrir a última regra.
  const ultimaRegra = (await page.getByText("Mais 2 lojas").boundingBox())!;
  const menu = (await page.getByRole("navigation", { name: "Menu" }).boundingBox())!;
  expect(ultimaRegra.y + ultimaRegra.height).toBeLessThanOrEqual(menu.y);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await semRolagemLateral(page);
  await page.getByText("Mais 2 lojas").press("Enter");
  await expect(page.getByText("Shopping Estação, São José do Rio Preto")).toBeVisible();

  await parceiro.goto("/parceiro/promocoes");
  await parceiro.getByRole("button", { name: "Pausar" }).click();
  await expect(parceiro.getByText("Pausada. Cupons")).toBeVisible();
  expect((await page.reload())?.status()).toBe(404);
  await expect(page.getByText("Esta promoção não está disponível")).toBeVisible();
  await page.getByRole("link", { name: "Ver outras promoções" }).click();
  await expect(page).toHaveURL(/\/clube$/);
});

test("o RH vê as regras; o Parceiro não abre a página", async ({ page, browser }) => {
  await entrar(page, "rh@aurora.example");
  await page.getByRole("link", { name: "15% no almoço" }).click();
  await expect(page.getByText("Só os funcionários geram cupons.")).toBeVisible();

  const parceiro = await (await browser.newContext()).newPage();
  await entrar(parceiro, "parceiro@cantina.example");
  expect((await parceiro.goto(page.url()))?.status()).toBe(404);
});
