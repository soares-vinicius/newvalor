import { expect, test } from "@playwright/test";
import { cpfDeTeste } from "../apoio/cpf";
import { entrar, semRolagemLateral } from "./apoio";

test("o RH confere, importa, reenvia sem duplicar, e a pessoa importada entra", async ({ page }) => {
  const marca = Date.now();
  const email = `bia-${marca}@aurora.example`;
  const arquivo = {
    name: "equipe.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`email;cpf;setor\n${email};${cpfDeTeste(marca % 1e9)};Loja\nsem-arroba;123;Loja\n`),
  };
  await entrar(page, "rh@aurora.example");
  await page.getByRole("link", { name: "Importar colaboradores" }).click();

  await page.getByRole("button", { name: "Conferir arquivo" }).click();
  await expect(page.getByText("Escolha um arquivo.")).toBeVisible();
  await expect(page.getByLabel("Arquivo CSV")).toBeFocused();

  await page.getByLabel("Arquivo CSV").setInputFiles(arquivo);
  await page.getByRole("button", { name: "Conferir arquivo" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Confira antes de importar" })).toBeFocused();
  await expect(page.getByText("Linha 3: E-mail e CPF inválidos.")).toBeVisible();
  await expect(page.getByText("As outras colunas do arquivo foram ignoradas")).toBeVisible();
  await semRolagemLateral(page);

  await page.getByRole("button", { name: "Importar 1 pessoa" }).click();
  await expect(page.getByRole("heading", { name: "Importação concluída" })).toBeFocused();

  await page.getByRole("button", { name: "Importar outro arquivo" }).click();
  await page.getByLabel("Arquivo CSV").setInputFiles(arquivo);
  await page.getByRole("button", { name: "Conferir arquivo" }).click();
  await expect(page.getByText("Não há nada para importar.")).toBeVisible();

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await entrar(page, email);
  await expect(page.getByRole("heading", { name: "Você entrou pela" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Importar colaboradores" })).toHaveCount(0);
  expect((await page.goto("/rh/colaboradores"))?.status()).toBe(404);
});

test("5.000 linhas são conferidas sem travar a tela", async ({ page }) => {
  const linhas = Array.from({ length: 5000 }, (_, i) => `p${i}@aurora.example;${cpfDeTeste(500_000_000 + i)}`);
  await entrar(page, "rh@aurora.example");
  await page.goto("/rh/colaboradores");
  await page.getByLabel("Arquivo CSV").setInputFiles({
    name: "cinco-mil.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(["email;cpf", ...linhas].join("\n")),
  });
  // Mede a maior pausa entre quadros enquanto o arquivo é conferido.
  await page.evaluate(() => {
    const janela = window as unknown as { maiorPausa: number };
    janela.maiorPausa = 0;
    let anterior = performance.now();
    const medir = () => {
      const agora = performance.now();
      janela.maiorPausa = Math.max(janela.maiorPausa, agora - anterior);
      anterior = agora;
      setTimeout(medir, 10);
    };
    medir();
  });
  await page.getByRole("button", { name: "Conferir arquivo" }).click();
  await expect(page.getByRole("button", { name: "Importar 5.000 pessoas" })).toBeVisible({ timeout: 10_000 });
  expect(await page.evaluate(() => (window as unknown as { maiorPausa: number }).maiorPausa)).toBeLessThan(1000);
});
