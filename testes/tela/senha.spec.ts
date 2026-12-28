import { expect, test, type Page } from "@playwright/test";
import { primeiroAcesso } from "../../banco/primeiro-acesso.mjs";
import { PORTA_COM_SENHA } from "../../playwright.config";
import { cnpjDeTeste } from "../apoio/cnpj";
import { semRolagemLateral } from "./apoio";

process.loadEnvFile(".env.local");
const SITE = `http://localhost:${PORTA_COM_SENHA}`;
const SENHA = "girassol azul 7";
const marca = Date.now();
test.use({ baseURL: SITE });

async function criarSenha(page: Page, link: string) {
  await page.goto(link);
  await semRolagemLateral(page);
  await page.getByLabel("Crie uma senha").fill(SENHA);
  await page.getByLabel("Repita a senha").fill(SENHA);
  await page.getByRole("button", { name: "Salvar e entrar" }).click();
  await expect(page).toHaveURL(/\/(inicio|admin|rh|parceiro)/);
}

async function entrarCom(page: Page, quem: string) {
  await page.goto("/entrar");
  await page.getByLabel("CPF ou matrícula").fill(quem);
  await page.getByLabel("Senha").fill(SENHA);
  await page.keyboard.press("Enter");
}

test("do primeiro Admin ao funcionário, sem nenhum e-mail", async ({ page, browser }) => {
  test.setTimeout(60_000);
  await criarSenha(page, await primeiroAcesso(process.env.BANCO_URL_DONO!, SITE, `dona-${marca}@equipe.example`));

  const cnpj = cnpjDeTeste(marca);
  await page.goto("/admin/empresas");
  await page.getByLabel("Nome da empresa").fill(`Empresa Senha ${marca}`);
  await page.getByLabel("CNPJ").fill(cnpj);
  await page.getByLabel("E-mail do RH").fill(`rh-${marca}@senha.example`);
  await page.getByRole("button", { name: "Cadastrar e convidar" }).click();
  await expect(page.getByText("Empresa cadastrada.")).toBeVisible();
  const link = await page.locator("code").first().innerText();
  await semRolagemLateral(page);

  const rh = await (await browser.newContext({ baseURL: SITE })).newPage();
  await criarSenha(rh, link);
  await rh.goto("/rh/colaboradores/novo");
  await rh.getByLabel("CPF", { exact: true }).fill("4321");
  await rh.getByLabel("Matrícula (opcional)").fill(`M${marca}`);
  await rh.getByRole("button", { name: "Cadastrar pessoa" }).click();
  await expect(rh.getByText("Ela cria a senha pelo convite")).toBeVisible();
  await semRolagemLateral(rh);
  await rh.goto("/rh/divulgar");
  await rh.getByRole("button", { name: "Ligar o convite" }).click();
  const convite = (await rh.getByText(/^http.*\/convite\//).first().innerText()).trim();
  await semRolagemLateral(rh);

  const pessoa = await (await browser.newContext({ baseURL: SITE })).newPage();
  await pessoa.goto(convite);
  await pessoa.getByLabel("CPF ou matrícula").fill("4321");
  await pessoa.getByLabel("Seu e-mail").fill(`lia-${marca}@pessoal.example`);
  await pessoa.getByLabel("Crie uma senha").fill("12345678");
  await pessoa.getByLabel("Repita a senha").fill("12345678");
  await pessoa.keyboard.press("Enter");
  await expect(pessoa.getByText("Esta senha é fácil de descobrir.")).toBeVisible();
  await expect(pessoa.getByLabel("Crie uma senha")).toBeFocused();
  await expect(pessoa.getByLabel("CPF ou matrícula")).toHaveValue("4321");
  await semRolagemLateral(pessoa);
  await pessoa.getByLabel("Crie uma senha").fill(SENHA);
  await pessoa.getByLabel("Repita a senha").fill(SENHA);
  await pessoa.getByRole("button", { name: "Criar senha e entrar" }).click();
  await pessoa.getByRole("button", { name: "Aceitar e ativar minha conta" }).click();
  await expect(pessoa).toHaveURL(/\/inicio/);

  await pessoa.getByRole("button", { name: "Sair" }).click();
  await entrarCom(pessoa, `m${marca}`);
  await expect(pessoa).toHaveURL(/\/inicio/);
  await rh.getByRole("button", { name: "Sair" }).click();
  await entrarCom(rh, cnpj);
  await expect(rh).toHaveURL(/\/clube/);
});

test("dados errados mantêm o número e explicam o que conferir", async ({ page }) => {
  await entrarCom(page, `x${marca}`);
  await expect(page.getByRole("status")).toContainText("Os dados não conferem");
  await expect(page.getByLabel("Senha")).toBeFocused();
  await expect(page.getByLabel("CPF ou matrícula")).toHaveValue(`x${marca}`);
  await semRolagemLateral(page);
});

test("um link que não existe orienta a pedir outro", async ({ page }) => {
  await page.goto("/acesso/nada");
  await expect(page.getByRole("heading", { name: "Este link não vale mais" })).toBeVisible();
});
