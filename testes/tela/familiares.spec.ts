import { expect, test, type Page } from "@playwright/test";
import { cpfDeTeste } from "../apoio/cpf";
import { codigoNovo, entrar, semRolagemLateral } from "./apoio";

const itemDe = (page: Page, apelido: string) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: apelido }) });

test("o funcionário convida um familiar, que entra, usa o clube e perde o acesso ao ser removido", async ({ page, browser }) => {
  const marca = Date.now();
  // O nome não aceita números.
  const apelido = `Rui ${[...String(marca).slice(-6)].map((n) => "abcdefghij"[Number(n)]).join("")}`;
  const cpf = cpfDeTeste((marca + 577) % 1e9);
  const email = `rui-${marca}@familia.example`;
  await entrar(page, "ana@aurora.example");
  await page.goto("/inicio");
  await page.getByRole("link", { name: "Convidar familiares" }).click();
  await page.getByLabel("Nome da pessoa").fill("Rui 2");
  await page.getByRole("button", { name: "Criar convite" }).click();
  await expect(page.getByText("Escreva um nome com até 40 letras, sem números.")).toBeVisible();
  await expect(page.getByLabel("Nome da pessoa")).toBeFocused();
  await page.getByLabel("Nome da pessoa").fill(apelido);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Convite pronto.")).toBeVisible();
  const naLista = itemDe(page, apelido);
  const endereco = (await naLista.getByText(/^http.*\/familia\/[0-9a-f]{20}$/).textContent())!;
  await expect(naLista.getByRole("link", { name: "Enviar pelo WhatsApp" })).toHaveAttribute("href", new RegExp(encodeURIComponent(endereco)));
  await semRolagemLateral(page);

  const rui = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const caminho = new URL(endereco).pathname;
  await rui.goto(caminho);
  await expect(rui.getByRole("heading", { name: "Entrar no clube da Empresa Aurora" })).toBeVisible();
  await rui.getByLabel("CPF").fill(cpf);
  await rui.getByLabel("Seu e-mail").fill(email);
  await rui.keyboard.press("Enter");
  await expect(rui.getByText("O convite é só para maiores de 18 anos.")).toBeVisible();
  await expect(rui.getByLabel("CPF")).toHaveValue(cpf);
  await rui.getByLabel("Tenho 18 anos ou mais").check();
  await semRolagemLateral(rui);
  await rui.getByRole("button", { name: "Receber código" }).click();
  await expect(rui.getByLabel("Código")).toBeFocused();
  await rui.getByLabel("Código").fill(await codigoNovo(email, 0));
  await semRolagemLateral(rui);
  await rui.keyboard.press("Enter");
  await expect(rui).toHaveURL(/\/termos$/);
  expect(rui.url()).not.toContain(cpf);
  await expect(rui.getByText("A empresa não vê que você participa")).toBeVisible();
  await rui.getByRole("button", { name: "Aceitar e ativar minha conta" }).click();
  await expect(rui).toHaveURL(/\/inicio$/);
  await expect(rui.getByRole("link", { name: "Convidar familiares" })).toHaveCount(0);
  expect((await rui.goto("/clube/familiares"))?.status()).toBe(404);
  await rui.goto("/perfil");
  await expect(rui.getByText("Familiar de funcionário")).toBeVisible();
  await expect(rui.getByText("O RH da sua empresa vê")).toHaveCount(0);
  await semRolagemLateral(rui);

  // O RH não acha a pessoa.
  const rh = await (await browser.newContext()).newPage();
  await entrar(rh, "rh@aurora.example");
  await rh.goto("/rh/colaboradores");
  await rh.getByLabel("Buscar por nome, e-mail, matrícula ou CPF completo").fill(email);
  await rh.keyboard.press("Enter");
  await expect(rh.getByText(/Nenhuma pessoa|0 pessoas/)).toBeVisible();

  await page.reload();
  await expect(naLista).toContainText("Já entrou");
  await expect(naLista).not.toContainText(email);
  await naLista.getByText("Remover", { exact: true }).click();
  await naLista.getByLabel("Entendi que o acesso").check();
  await naLista.getByRole("button", { name: "Remover agora" }).click();
  await expect(naLista).toHaveCount(0);
  await rui.goto("/clube");
  await expect(rui).toHaveURL(/\/entrar$/);
  await rui.goto(caminho);
  await expect(rui.getByRole("heading", { name: "Este convite não vale mais" })).toBeVisible();
});

test("RH e Parceiro não abrem os familiares", async ({ page, browser }) => {
  await entrar(page, "rh@aurora.example");
  const parceiro = await (await browser.newContext()).newPage();
  await entrar(parceiro, "parceiro@cantina.example");
  for (const pagina of [page, parceiro]) expect((await pagina.goto("/clube/familiares"))?.status()).toBe(404);
});
