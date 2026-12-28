import { expect, test, type Page } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

test("a pessoa vê o que não vale antes do botão, avisa a recusa, e a equipe confere", async ({ page, browser }) => {
  test.slow(); // três pessoas em três aparelhos
  const titulo = `Lanche ${Date.now()}`;
  const outraTela = async (email: string): Promise<Page> => {
    const tela = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await entrar(tela, email);
    return tela;
  };
  const parceiro = await outraTela("parceiro@cantina.example");
  await parceiro.goto("/parceiro/promocoes/nova");
  await parceiro.getByLabel("Nome da promoção").fill(titulo);
  await parceiro.getByLabel("Não vale para").fill("Bebidas e feriados.");
  await parceiro.getByLabel("Categoria").selectOption("Alimentação");
  await parceiro.getByLabel("Desconto em %").fill("20");
  await parceiro.getByLabel("Vale até o dia").fill("2099-12-31");
  await parceiro.getByLabel("Total de cupons").fill("1");
  for (const loja of await parceiro.getByRole("group", { name: "Lojas que aceitam" }).getByRole("checkbox").all()) await loja.check();
  await parceiro.getByRole("button", { name: "Enviar para aprovação" }).click();
  await expect(parceiro.getByRole("listitem").filter({ hasText: titulo })).toContainText("Em análise");

  const equipe = await outraTela("admin@vantae.example");
  await equipe.goto("/admin/promocoes");
  await equipe.getByRole("button", { name: `Aprovar: ${titulo}` }).click();
  await expect(equipe.getByText(`Promoção aprovada: ${titulo}`)).toBeVisible();

  await entrar(page, "ana@aurora.example");
  await page.goto("/clube");
  await page.getByRole("link", { name: titulo }).click();
  await expect(page.getByText("Não vale para: Bebidas e feriados.")).toBeVisible();
  await expect(page.getByText("Em uma compra de R$ 100,00, você paga R$ 80,00.")).toBeVisible();
  // As promoções parecidas, mais abaixo, podem ter o selo.
  await expect(page.getByRole("heading", { level: 1 }).locator("..").getByText("Conferida em")).toHaveCount(0);
  await semRolagemLateral(page);
  await page.getByRole("button", { name: "Gerar cupom" }).click();

  const pergunta = page.getByRole("form", { name: `Funcionou na loja? ${titulo}` });
  await pergunta.getByRole("button", { name: "Não, a loja recusou" }).press("Enter");
  // Outros testes podem ter criado mais lojas na marca: aí a tela pergunta qual.
  const avisar = pergunta.getByRole("button", { name: "Avisar recusa" });
  const avisado = pergunta.getByText("Você avisou que a loja recusou.");
  await expect(avisar.or(avisado)).toBeVisible();
  if (await avisar.isVisible()) {
    await expect(pergunta.getByRole("combobox")).toBeFocused();
    await avisar.press("Enter");
  }
  await expect(avisado).toBeVisible();
  await expect(avisado).toBeFocused();
  await semRolagemLateral(page);

  await equipe.goto("/admin/promocoes");
  const recusa = equipe.getByRole("region", { name: "Cupons recusados na loja" }).getByRole("listitem").filter({ hasText: titulo });
  await expect(recusa).toContainText("1 pessoa avisou");
  await expect(recusa).not.toContainText("ana@");
  await recusa.getByRole("button", { name: `Marcar como conferida: ${titulo}` }).click();
  await semRolagemLateral(equipe);
  await recusa.getByRole("button", { name: "Sim, marcar como conferida" }).click();
  await expect(equipe.getByText(`Promoção conferida: ${titulo}`)).toBeFocused();

  await page.reload();
  await expect(pergunta.getByText("Conferimos com a loja.")).toBeVisible();
});
