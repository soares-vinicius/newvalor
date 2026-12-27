import { expect, test } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

test("a pessoa muda e apaga o próprio nome só com o teclado", async ({ page }) => {
  await entrar(page, "ana@aurora.example");
  await page.getByRole("link", { name: "Meu perfil" }).press("Enter");
  await expect(page.getByRole("heading", { name: "Meu perfil" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Meu perfil" })).toHaveAttribute("aria-current", "page");
  for (const dado of ["ana@aurora.example", "Funcionário", "Empresa Aurora"]) {
    await expect(page.getByRole("definition").filter({ hasText: dado })).toBeVisible();
  }
  await semRolagemLateral(page);

  const nome = page.getByLabel("Seu nome");
  await nome.fill("Ana 123");
  await nome.press("Enter");
  await expect(page.getByText("Escreva só o nome, sem números.")).toBeVisible();
  await expect(nome).toBeFocused();

  await nome.fill("Ana Souza");
  await nome.press("Enter");
  await expect(page.getByText("Nome salvo.")).toBeVisible();
  await page.reload();
  await expect(nome).toHaveValue("Ana Souza");
  await page.getByRole("link", { name: "Promoções" }).click();
  await expect(page.getByText("Olá, Ana Souza! Você entrou pela Empresa Aurora.")).toBeVisible();

  await page.goto("/perfil");
  await nome.fill("");
  await nome.press("Enter");
  await expect(page.getByText("Seu perfil está sem nome.")).toBeVisible();
  await page.goto("/clube");
  await expect(page.getByText("Olá,")).toHaveCount(0);
});

for (const [email, acesso, organizacao] of [
  ["rh@aurora.example", "Empresa (RH)", "Empresa Aurora"],
  ["parceiro@cantina.example", "Parceiro", "Cantina Exemplo"],
  ["admin@vantae.example", "Equipe Vantaê", null],
] as const) {
  test(`${email} abre o próprio perfil`, async ({ page }) => {
    await entrar(page, email);
    await page.getByRole("link", { name: "Meu perfil" }).click();
    await expect(page.getByRole("definition")).toHaveText([email, acesso, ...(organizacao ? [organizacao] : [])]);
    await semRolagemLateral(page);
  });
}

test("quem não entrou vai para a entrada", async ({ page }) => {
  await page.goto("/perfil");
  await expect(page).toHaveURL(/\/entrar$/);
});
