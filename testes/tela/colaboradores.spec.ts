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
  await page.getByRole("link", { name: "Colaboradores" }).click();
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
  // Primeira entrada: sem aceitar os termos, nenhuma outra página abre.
  await expect(page).toHaveURL(/\/termos$/);
  await expect(page.getByRole("heading", { name: "Como usamos seus dados" })).toBeVisible();
  await semRolagemLateral(page);
  await page.goto("/clube");
  await expect(page).toHaveURL(/\/termos$/);
  await page.getByRole("button", { name: "Aceitar e ativar minha conta" }).press("Enter");
  await expect(page.getByText("Você entrou pela")).toBeVisible();
  await page.getByRole("link", { name: "Como usamos seus dados" }).click();
  await expect(page.getByText("Você aceitou a versão de")).toBeVisible();
  await expect(page.getByRole("button", { name: "Aceitar e ativar minha conta" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Colaboradores" })).toHaveCount(0);
  expect((await page.goto("/rh/colaboradores"))?.status()).toBe(404);
});

test("5.000 linhas são conferidas sem travar a tela", async ({ page }) => {
  const linhas = Array.from({ length: 5000 }, (_, i) => `p${i}@aurora.example;${cpfDeTeste(500_000_000 + i)}`);
  await entrar(page, "rh@aurora.example");
  await page.goto("/rh/colaboradores/importar");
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

test("o RH desliga uma pessoa, só depois de confirmar, e a sessão aberta dela cai", async ({ page, browser }) => {
  const marca = Date.now();
  const email = `caio-${marca}@aurora.example`;
  await entrar(page, "rh@aurora.example");
  await page.goto("/rh/colaboradores/importar");
  await page.getByLabel("Arquivo CSV").setInputFiles({
    name: "caio.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`email;cpf\n${email};${cpfDeTeste((marca + 7) % 1e9)}`),
  });
  await page.getByRole("button", { name: "Conferir arquivo" }).click();
  await page.getByRole("button", { name: "Importar 1 pessoa" }).click();
  await expect(page.getByRole("heading", { name: "Importação concluída" })).toBeVisible();

  const outroAparelho = await browser.newContext();
  const telaDoCaio = await outroAparelho.newPage();
  await entrar(telaDoCaio, email);
  await telaDoCaio.getByRole("button", { name: "Aceitar e ativar minha conta" }).click();
  await expect(telaDoCaio).toHaveURL(/\/clube$/);

  await page.getByRole("link", { name: "Ver colaboradores" }).click();
  await page.getByLabel("Buscar por e-mail").fill(email);
  await page.keyboard.press("Enter");
  await expect(page.getByText("1 pessoa encontrada.")).toBeVisible();
  expect(page.url()).not.toContain("caio");

  const abrir = page.getByRole("button", { name: `Desligar ${email}` });
  await abrir.click();
  await expect(page.getByRole("button", { name: "Manter acesso" })).toBeFocused();
  await semRolagemLateral(page);
  await page.keyboard.press("Escape");
  await expect(abrir).toBeFocused();
  await telaDoCaio.reload();
  await expect(telaDoCaio).toHaveURL(/\/clube$/);

  await abrir.click();
  await page.getByRole("button", { name: "Desligar e bloquear" }).click();
  await expect(page.getByText(`${email} não tem mais acesso.`)).toBeFocused();
  await expect(page.getByText("Desligada", { exact: true })).toBeVisible();
  await expect(abrir).toHaveCount(0);

  await telaDoCaio.reload();
  await expect(telaDoCaio).toHaveURL(/\/entrar$/);
  await outroAparelho.close();
});

test("o RH cadastra uma pessoa sem planilha, e ela consegue entrar", async ({ page }) => {
  const marca = Date.now();
  const email = `duda-${marca}@aurora.example`;
  const cpf = cpfDeTeste((marca + 13) % 1e9);
  await entrar(page, "rh@aurora.example");
  await page.goto("/rh/colaboradores");
  await page.getByRole("link", { name: "Cadastrar uma pessoa" }).click();
  await expect(page.getByRole("heading", { name: "Cadastrar uma pessoa" })).toBeVisible();

  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("CPF").fill("123");
  await page.keyboard.press("Enter");
  await expect(page.getByText("O CPF não é válido.")).toBeVisible();
  await expect(page.getByLabel("CPF")).toBeFocused();
  await expect(page.getByLabel("E-mail")).toHaveValue(email);

  await page.getByLabel("CPF").fill(cpf);
  await page.keyboard.press("Enter");
  await expect(page.getByText(`${email} já pode entrar`)).toBeVisible();
  await expect(page.getByLabel("CPF")).toHaveValue("");
  expect(page.url()).not.toContain(cpf);
  await semRolagemLateral(page);

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await entrar(page, email);
  await expect(page.getByRole("heading", { name: "Como usamos seus dados" })).toBeVisible();
});

test("a troca de e-mail pedida pelo RH só vale depois que a pessoa confirma", async ({ page, browser }) => {
  const marca = Date.now();
  const atual = `eva-${marca}@aurora.example`;
  const novo = `eva.nova-${marca}@aurora.example`;
  const cpf = cpfDeTeste((marca + 29) % 1e9);
  await entrar(page, "rh@aurora.example");
  await page.goto("/rh/colaboradores/novo");
  const cadastrar = async (email: string) => {
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("CPF").fill(cpf);
    await page.keyboard.press("Enter");
  };
  await cadastrar(atual);
  await expect(page.getByText(`${atual} já pode entrar`)).toBeVisible();

  // Sem aceitar os termos: responder não pode depender da ativação, que o RH não deve descobrir.
  const eva = await (await browser.newContext()).newPage();
  await entrar(eva, atual);
  await expect(eva).toHaveURL(/\/termos$/);

  await cadastrar(novo);
  await expect(page.getByText(`O e-mail só muda para ${novo} depois`)).toBeVisible();
  await semRolagemLateral(page);

  await eva.reload();
  await eva.getByRole("link", { name: "Ver o pedido" }).click();
  await expect(eva.getByText(novo)).toBeVisible();
  await semRolagemLateral(eva);

  // O RH muda o pedido enquanto a pessoa lê: a confirmação antiga não vale.
  const outro = `eva.outra-${marca}@aurora.example`;
  await cadastrar(outro);
  await expect(page.getByText(`O e-mail só muda para ${outro} depois`)).toBeVisible();
  await eva.getByRole("button", { name: "Confirmar e sair" }).press("Enter");
  await expect(eva.getByText("O pedido mudou ou já foi respondido.")).toBeFocused();
  await cadastrar(novo);
  await expect(page.getByText(`O e-mail só muda para ${novo} depois`)).toBeVisible();
  await eva.reload();
  await eva.getByRole("button", { name: "Confirmar e sair" }).press("Enter");
  await expect(eva).toHaveURL(/\/entrar$/);
  await entrar(eva, novo);
  await eva.getByRole("button", { name: "Aceitar e ativar minha conta" }).click();
  await expect(eva.getByText("Você entrou pela")).toBeVisible();
  await expect(eva.getByRole("link", { name: "Ver o pedido" })).toHaveCount(0);
});
