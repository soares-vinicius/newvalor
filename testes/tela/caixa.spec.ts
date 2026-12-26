import { expect, test } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

test("do cupom gerado ao desconto no caixa", async ({ browser, page: caixa }) => {
  const parceiro = await (await browser.newContext()).newPage();
  await entrar(parceiro, "parceiro@cantina.example");
  await parceiro.getByRole("button", { name: "Trocar código da loja Centro" }).click();
  await parceiro.getByRole("button", { name: "Gerar novo código" }).click();
  const codigoDaLoja = await parceiro.getByText(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/).innerText();

  const ana = await (await browser.newContext()).newPage();
  await entrar(ana, "ana@aurora.example");
  await ana.getByRole("link", { name: "15% no almoço" }).click();
  await ana.getByRole("button", { name: "Gerar cupom" }).click();
  const doAlmoco = ana.getByRole("listitem").filter({ hasText: "15% no almoço" });
  const codigoDoCupom = await doAlmoco.getByText(/^([0-9A-F]{4}-){2}[0-9A-F]{4}$/).innerText();

  await caixa.goto("/");
  await caixa.getByRole("link", { name: "Valide um cupom" }).click();
  await caixa.getByRole("button", { name: "Validar cupom" }).click();
  await expect(caixa.getByText("Digite o código da loja.")).toBeVisible();
  await expect(caixa.getByLabel("Código da loja")).toBeFocused();

  await caixa.getByLabel("Código da loja").fill(codigoDaLoja);
  await caixa.getByLabel("Código do cupom").fill(codigoDoCupom.toLowerCase());
  await caixa.getByLabel("Valor da compra").fill("84,90");
  await caixa.getByLabel("Valor da compra").press("Enter");
  const aceito = caixa.getByRole("status");
  await expect(aceito).toContainText("Cupom aceito");
  await expect(caixa.getByRole("heading", { name: "Cupom aceito" })).toBeFocused();
  await expect(aceito).toContainText("Economia declarada");
  await expect(aceito).toContainText(/R\$\s12,73/);
  await expect(aceito).toContainText(/R\$\s72,17/);
  await expect(aceito).toContainText("não é conferida com a nota");
  await semRolagemLateral(caixa);

  // O código da loja continua no campo para o próximo cliente.
  await expect(caixa.getByLabel("Código da loja")).toHaveValue(codigoDaLoja);
  await caixa.getByLabel("Código do cupom").fill(codigoDoCupom);
  await caixa.getByLabel("Valor da compra").fill("10");
  await caixa.getByRole("button", { name: "Validar cupom" }).click();
  await expect(caixa.getByText(/Este cupom já foi usado em \d/)).toBeVisible();
  await expect(caixa.getByText("Cupom aceito")).toHaveCount(0);

  await ana.reload();
  const economia = ana.getByRole("region", { name: "Quanto você economizou" });
  await expect(economia.getByRole("listitem").filter({ hasText: "15% no almoço" })).toContainText(/R\$\s12,73/);
  await expect(ana.getByText(codigoDoCupom)).toHaveCount(0);
  await semRolagemLateral(ana);
});
