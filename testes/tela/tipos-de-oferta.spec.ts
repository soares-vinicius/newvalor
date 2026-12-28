import { expect, test } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

test("leve 2, pague 1: do formulário do Parceiro ao caixa, sem valor em reais", async ({ page, browser }) => {
  test.slow(); // passa pelos quatro perfis
  const agora = Date.now();
  const titulo = `Pizza em dobro ${agora}`;
  const abrir = async (email: string) => {
    const pagina = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await entrar(pagina, email);
    return pagina;
  };

  // Marca própria: trocar o código da Cantina atrapalharia o teste do caixa.
  const equipe = await abrir("admin@vantae.example");
  await equipe.goto("/admin/marcas");
  await equipe.getByLabel("Nome da marca").fill(`Pizzaria ${agora}`);
  await equipe.getByLabel("CNPJ").fill("11.222.333/0001-81");
  await equipe.getByLabel("E-mail do Parceiro").fill(`pizza-${agora}@pizza.example`);
  await equipe.keyboard.press("Enter");
  await expect(equipe.getByText("Convite enviado")).toBeVisible();

  const parceiro = await abrir(`pizza-${agora}@pizza.example`);
  await parceiro.getByLabel("Nome da loja").fill("Centro");
  await parceiro.getByLabel("Cidade").fill("Santos");
  await parceiro.keyboard.press("Enter");
  const codigoDaLoja = await parceiro.getByText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/).innerText();

  await parceiro.goto("/parceiro/promocoes/nova");
  await parceiro.getByLabel("Nome da promoção").fill(titulo);
  await parceiro.getByLabel("Categoria").selectOption("Alimentação");
  // O cashback é uma simulação, então só a demonstração o oferece.
  await expect(parceiro.getByRole("option", { name: "Cashback" })).toHaveCount(0);
  await parceiro.getByLabel("Tipo de oferta").selectOption("Leve mais, pague menos");
  await expect(parceiro.getByLabel("Desconto em %")).toHaveCount(0);
  await expect(parceiro.getByText("não soma na economia em reais")).toBeVisible();
  await parceiro.getByLabel("A pessoa leva").fill("2");
  await parceiro.getByLabel("E paga").fill("2");
  await parceiro.getByLabel("Vale até o dia").fill("2099-12-31");
  await parceiro.getByLabel("Total de cupons").fill("100");
  await parceiro.getByRole("button", { name: "Enviar para aprovação" }).click();
  await expect(parceiro.getByText("Precisa ser menor do que a pessoa leva.")).toBeVisible();
  await expect(parceiro.getByLabel("E paga")).toBeFocused();
  await expect(parceiro.getByLabel("Tipo de oferta")).toHaveValue("leve_pague");
  await expect(parceiro.getByLabel("A pessoa leva")).toHaveValue("2");
  await semRolagemLateral(parceiro);
  await parceiro.getByLabel("E paga").fill("1");
  await parceiro.getByRole("button", { name: "Enviar para aprovação" }).click();
  await expect(parceiro.getByRole("listitem").filter({ hasText: titulo })).toContainText("Leve 2, pague 1");

  await equipe.goto("/admin/promocoes");
  await expect(equipe.getByRole("listitem").filter({ hasText: titulo }).first()).toContainText("Leve 2, pague 1");
  await equipe.getByRole("button", { name: `Aprovar: ${titulo}` }).click();
  await expect(equipe.getByRole("listitem").filter({ hasText: titulo })).toHaveCount(0);

  const ana = await abrir("ana@aurora.example");
  await expect(ana.getByRole("listitem").filter({ hasText: titulo })).toContainText("Leve 2, pague 1");
  await ana.getByRole("link", { name: titulo }).click();
  await expect(ana.getByText("Leve 2, pague 1")).toBeVisible();
  await semRolagemLateral(ana);
  await ana.getByRole("button", { name: "Gerar cupom" }).click();
  const meu = ana.getByRole("listitem").filter({ hasText: titulo });
  await expect(meu).toContainText("Leve 2, pague 1");
  const codigo = await meu.getByText(/^([0-9A-F]{4}-){2}[0-9A-F]{4}$/).innerText();

  await page.goto("/loja");
  await page.getByLabel("Código da loja").fill(codigoDaLoja);
  await page.getByLabel("Código do cupom").fill(codigo);
  await page.getByRole("button", { name: "Validar cupom" }).click();
  const aceito = page.getByRole("status");
  await expect(aceito).toContainText("Leve 2, pague 1");
  await expect(aceito).toContainText("sem valor em reais");
  await expect(aceito).not.toContainText("Cobrar");
  await semRolagemLateral(page);

  await ana.reload();
  await expect(ana.getByRole("region", { name: "Quanto você economizou" }).getByRole("listitem").filter({ hasText: titulo })).toContainText(
    "Sem valor em reais",
  );
  await semRolagemLateral(ana);

  // Tira do ar, para não mudar a lista dos outros testes.
  await parceiro.reload();
  await parceiro.getByRole("button", { name: "Pausar" }).click();
  await expect(parceiro.getByText("Pausada. Cupons")).toBeVisible();
});
