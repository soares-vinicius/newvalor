import { expect, test } from "@playwright/test";
import { entrar, mensagensPara, semRolagemLateral } from "./apoio";

/** CNPJ fictício e válido, diferente a cada execução. */
function cnpjNovo(): string {
  let cnpj = `TESTE${Date.now().toString(36).toUpperCase().slice(-7)}`;
  for (const pesos of [[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]]) {
    const resto = pesos.reduce((soma, peso, i) => soma + (cnpj.charCodeAt(i) - 48) * peso, 0) % 11;
    cnpj += resto < 2 ? 0 : 11 - resto;
  }
  return cnpj;
}

test("o administrador cadastra uma empresa, e o RH convidado consegue entrar", async ({ page }) => {
  const cnpj = cnpjNovo();
  const emailDoRh = `rh-${cnpj.toLowerCase()}@jacaranda.example`;
  await entrar(page, "admin@vantae.example");
  await expect(page.getByRole("heading", { name: "Cadastrar empresa" })).toBeVisible();

  await page.getByLabel("Nome da empresa").fill("Empresa Jacarandá");
  await page.getByLabel("CNPJ").fill("11.222.333/0001-82");
  await page.getByLabel("E-mail do RH").fill(emailDoRh);
  await page.keyboard.press("Enter");
  await expect(page.getByText("O CNPJ não é válido")).toBeVisible();
  await expect(page.getByLabel("CNPJ")).toBeFocused();
  await expect(page.getByLabel("Nome da empresa")).toHaveValue("Empresa Jacarandá");

  await page.getByLabel("CNPJ").fill("11.222.333/0001-81");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Já existe uma empresa com este CNPJ")).toBeVisible();

  await page.getByLabel("CNPJ").fill(cnpj);
  await page.keyboard.press("Enter");
  await expect(page.getByText(`Convite enviado para ${emailDoRh}`)).toBeVisible();
  await expect(page.getByText(`RH: ${emailDoRh}`)).toBeVisible();
  await semRolagemLateral(page);
  expect(await mensagensPara(emailDoRh)).toHaveLength(1);

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await entrar(page, emailDoRh);
  await expect(page.getByRole("heading", { name: "Você entrou pela Empresa Jacarandá" })).toBeVisible();
});

test("o RH não abre a área da administração", async ({ page }) => {
  await entrar(page, "rh@aurora.example");
  const resposta = await page.goto("/admin/empresas");
  expect(resposta?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Não encontramos esta página" })).toBeVisible();
});
