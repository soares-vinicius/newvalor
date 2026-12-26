import { expect, test } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

test("o Parceiro cria, a equipe devolve e depois aprova, e o Parceiro pausa", async ({ page, browser }) => {
  const titulo = `Jantar ${Date.now()}`;
  await entrar(page, "parceiro@cantina.example");
  await page.getByRole("link", { name: "Promoções" }).click();
  await page.getByRole("link", { name: "Criar promoção" }).click();
  await expect(page.getByRole("heading", { name: "Criar promoção" })).toBeVisible();

  await page.getByLabel("Nome da promoção").fill(titulo);
  await page.getByLabel("Categoria").selectOption("Alimentação");
  await page.getByLabel("Vale até o dia").fill("2020-01-01");
  await page.getByLabel("Total de cupons").fill("100");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Use um número inteiro de 1 a 100.")).toBeVisible();
  await expect(page.getByText("Este dia já passou.")).toBeVisible();
  await expect(page.getByLabel("Desconto em %")).toBeFocused();
  await semRolagemLateral(page);

  // O que já estava certo continua preenchido depois do erro, mesmo no segundo.
  await page.getByLabel("Desconto em %").fill("20");
  await page.getByRole("checkbox", { name: "Centro, São Paulo" }).uncheck();
  await page.getByLabel("Vale até o dia").fill("2099-12-31");
  await page.getByRole("button", { name: "Enviar para aprovação" }).click();
  await expect(page.getByText("Escolha pelo menos uma loja.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Centro, São Paulo" })).toBeFocused();
  await expect(page.getByLabel("Categoria")).toHaveValue("alimentacao");
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Enviar para aprovação" }).click();

  const minha = page.getByRole("listitem").filter({ hasText: titulo });
  await expect(minha).toContainText("Em análise pela nossa equipe");
  await expect(minha).toContainText("Vale até 31/12/2099");
  await semRolagemLateral(page);

  const outroAparelho = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const equipe = await outroAparelho.newPage();
  await entrar(equipe, "admin@vantae.example");
  await equipe.getByRole("link", { name: "Promoções" }).click();
  const naFila = equipe.getByRole("listitem").filter({ hasText: titulo });
  await expect(naFila).toContainText("Cantina Exemplo");
  await equipe.getByRole("button", { name: `Devolver: ${titulo}` }).press("Enter");
  await expect(naFila.getByRole("textbox")).toBeFocused();
  await naFila.getByRole("button", { name: "Cancelar" }).press("Enter");
  await expect(equipe.getByRole("button", { name: `Devolver: ${titulo}` })).toBeFocused();
  await equipe.keyboard.press("Enter");
  await naFila.getByRole("button", { name: "Devolver" }).click();
  await expect(naFila.getByText("Escreva o que corrigir")).toBeVisible();
  await naFila.getByRole("textbox").fill("Diga se vale para bebidas.");
  await semRolagemLateral(equipe);
  await naFila.getByRole("button", { name: "Devolver" }).click();
  await expect(naFila).toHaveCount(0);

  await page.reload();
  await expect(minha).toContainText("Diga se vale para bebidas.");
  await minha.getByRole("link", { name: "Corrigir e reenviar" }).click();
  await expect(page.getByLabel("Vale até o dia")).toHaveValue("2099-12-31");
  await expect(page.getByLabel("Categoria")).toHaveValue("alimentacao");
  await page.getByLabel("Nome da promoção").fill(`${titulo} sem bebidas`);
  await page.keyboard.press("Enter");
  await expect(minha).toContainText("Em análise pela nossa equipe");

  await equipe.reload();
  await equipe.getByRole("button", { name: `Aprovar: ${titulo} sem bebidas` }).press("Enter");
  await expect(naFila).toHaveCount(0);
  await expect(equipe.getByText(`Promoção aprovada: ${titulo} sem bebidas`)).toBeFocused();
  await outroAparelho.close();

  await page.reload();
  await expect(minha).toContainText("No ar");
  await minha.getByRole("button", { name: "Pausar" }).press("Enter");
  await expect(minha).toContainText("Cupons já gerados continuam valendo.");
  await expect(minha.getByRole("button", { name: "Retomar" })).toBeFocused();
});

test("RH e funcionário não abrem as promoções do Parceiro nem a aprovação", async ({ page }) => {
  await entrar(page, "ana@aurora.example");
  for (const alheia of ["/parceiro/promocoes", "/parceiro/promocoes/nova", "/admin/promocoes"]) {
    expect((await page.goto(alheia))?.status(), alheia).toBe(404);
  }
});
