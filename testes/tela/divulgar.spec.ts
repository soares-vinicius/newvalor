import { expect, test } from "@playwright/test";
import { cpfDeTeste } from "../apoio/cpf";
import { codigoNovo, entrar, semRolagemLateral } from "./apoio";

test("o RH liga o convite, imprime o cartaz, e quem não tem e-mail da empresa entra", async ({ page, browser }) => {
  const marca = Date.now();
  const cpf = cpfDeTeste((marca + 131) % 1e9);
  const email = `lia-${marca}@pessoal.example`;
  await entrar(page, "rh@aurora.example");
  await page.goto("/rh/colaboradores/novo");
  await page.getByLabel("CPF").fill(cpf);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Pessoa cadastrada sem e-mail.")).toBeVisible();
  await semRolagemLateral(page);

  await page.goto("/rh/colaboradores");
  await page.getByRole("link", { name: "Divulgar o clube" }).click();
  const ligar = page.getByRole("button", { name: "Ligar o convite" });
  await ligar.press("Enter");
  const endereco = (await page.getByText(/^http.*\/convite\/[0-9a-f]{20}$/).textContent())!;
  await expect(page.getByRole("link", { name: "Abrir no WhatsApp" })).toHaveAttribute("href", new RegExp(encodeURIComponent(endereco)));
  await semRolagemLateral(page);

  await page.getByRole("link", { name: "Ver e imprimir" }).click();
  await expect(page.getByRole("heading", { name: "Descontos para quem trabalha na Empresa Aurora" })).toBeVisible();
  await expect(page.getByRole("img", { name: "QR code para entrar no clube" })).toBeVisible();
  await semRolagemLateral(page);
  // O cartaz sai em uma folha só.
  const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);

  const lia = await (await browser.newContext()).newPage();
  const caminho = new URL(endereco).pathname;
  await lia.goto(caminho);
  await expect(lia.getByRole("heading", { name: "Entrar no clube da Empresa Aurora" })).toBeVisible();
  await lia.getByLabel("CPF").fill("12a");
  await lia.keyboard.press("Enter");
  await expect(lia.getByText("O CPF não é válido.")).toBeVisible();
  await expect(lia.getByLabel("CPF")).toBeFocused();
  await lia.getByLabel("CPF").fill(cpf);
  await lia.getByLabel("Seu e-mail").fill(email);
  await semRolagemLateral(lia);
  await lia.keyboard.press("Enter");
  await expect(lia.getByLabel("Código")).toBeFocused();
  await lia.getByLabel("Código").fill(await codigoNovo(email, 0));
  await semRolagemLateral(lia);
  await lia.keyboard.press("Enter");
  await expect(lia).toHaveURL(/\/termos$/);
  expect(lia.url()).not.toContain(cpf);

  // O RH acha a pessoa pelo CPF e pode refazer a entrada.
  await page.goto("/rh/colaboradores");
  await page.getByLabel("Buscar por nome, e-mail, matrícula ou CPF completo").fill(cpf);
  await page.keyboard.press("Enter");
  await expect(page.getByText("1 pessoa encontrada.")).toBeVisible();
  expect(page.url()).not.toContain(cpf);
  await page.getByRole("link", { name: email }).click();
  await page.getByLabel("Entendi que a conta atual acaba agora").check();
  await page.getByRole("button", { name: "Refazer a entrada" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Pessoa sem e-mail" })).toBeVisible();
  await semRolagemLateral(page);
  await lia.goto("/clube");
  await expect(lia).toHaveURL(/\/entrar$/);

  await page.goto("/rh/divulgar");
  await page.getByText("Trocar ou desligar o convite").click();
  await page.getByRole("button", { name: "Desligar o convite" }).press("Enter");
  await expect(page.getByText("Convite desligado.")).toBeVisible();
  await lia.goto(caminho);
  await expect(lia.getByRole("heading", { name: "Este convite não vale mais" })).toBeVisible();
});

test("o painel mostra o retorno como estimativa", async ({ page }) => {
  await entrar(page, "rh@aurora.example");
  await page.goto("/rh/painel");
  const retorno = page.getByRole("region", { name: "Retorno do clube" });
  await expect(retorno).toContainText(/Para cada R\$ 1,00 pago, a equipe economizou R\$\s7,10\./);
  await expect(retorno).toContainText("não é conferido com a nota");
  await semRolagemLateral(page);
});

test("o funcionário não abre a divulgação nem o cartaz", async ({ page }) => {
  await entrar(page, "ana@aurora.example");
  for (const endereco of ["/rh/divulgar", "/rh/divulgar/cartaz"]) expect((await page.goto(endereco))?.status()).toBe(404);
});
