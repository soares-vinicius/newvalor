import { expect, test } from "@playwright/test";
import { cpfDeTeste } from "../apoio/cpf";
import { ProvedorDeTeste } from "../apoio/provedor";
import { entrar, semRolagemLateral } from "./apoio";

test("o RH cria a chave, a folha envia a lista, e o RH vê o resultado", async ({ page, request }) => {
  await entrar(page, "rh@aurora.example");
  await page.goto("/rh/colaboradores/importar");
  await page.getByRole("link", { name: "ligação com a folha" }).click();
  await expect(page.getByText("A ligação está desligada.")).toBeVisible();
  await page.getByRole("button", { name: "Criar a chave" }).press("Enter");
  const chave = (await page.getByText(/^folha_[\w-]{43}$/).textContent())!;
  await semRolagemLateral(page);

  const cpf = cpfDeTeste((Date.now() + 271) % 1e9);
  const enviar = (situacao: string) =>
    request.post("/api/folha", {
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "text/csv" },
      data: `email;cpf;situacao\n;${cpf};${situacao}`,
    });
  expect(await (await enviar("ativo")).json()).toMatchObject({ gravado: true, novas: 1 });
  expect(await (await enviar("desligado")).json()).toMatchObject({ gravado: true, desligadas: 1 });

  await page.reload();
  await expect(page.getByText(chave)).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Último envio" })).toContainText(/Desligadas\s*1/);
  await page.getByText("Exemplo para a TI").click();
  await semRolagemLateral(page);

  await page.getByText("Trocar a chave ou desligar").click();
  await page.getByRole("button", { name: "Desligar a ligação" }).press("Enter");
  await expect(page.getByText("Ligação desligada.")).toBeVisible();
  expect((await enviar("ativo")).status()).toBe(401);
});

test("a equipe liga o login da empresa, e a pessoa entra com ele", async ({ page, browser }) => {
  const provedor = await new ProvedorDeTeste().abrir();
  const numero = Date.now();
  const dominio = `d${numero}.example`;
  const emailDoRh = `rh@${dominio}`;
  try {
    await entrar(page, "admin@vantae.example");
    await page.getByLabel("Nome da empresa").fill(`Empresa ${numero}`);
    await page.getByLabel("CNPJ").fill(cnpjNovo(numero));
    await page.getByLabel("E-mail do RH").fill(emailDoRh);
    await page.keyboard.press("Enter");
    await expect(page.getByText(`Convite enviado para ${emailDoRh}`)).toBeVisible();
    await page.getByRole("link", { name: `Editar: Empresa ${numero}` }).click();

    const quadro = page.getByRole("region", { name: "Login da empresa" });
    await expect(quadro).toContainText("/api/login-da-empresa");
    await quadro.getByLabel("Endereço do serviço de login").fill(provedor.emissor);
    await quadro.getByLabel("ID do cliente").fill(ProvedorDeTeste.CLIENTE);
    await quadro.getByLabel("Segredo do cliente").fill(ProvedorDeTeste.SEGREDO);
    await quadro.getByLabel("Domínios de e-mail da empresa").fill("gmail.com");
    await page.keyboard.press("Enter");
    await expect(quadro.getByText("Este domínio é aberto a qualquer pessoa.")).toBeVisible();
    await expect(quadro.getByLabel("Domínios de e-mail da empresa")).toBeFocused();
    await quadro.getByLabel("Segredo do cliente").fill(ProvedorDeTeste.SEGREDO);
    await quadro.getByLabel("Domínios de e-mail da empresa").fill(dominio);
    await quadro.getByLabel(/Aceitar só o login da empresa/).check();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(quadro.getByText("Login da empresa ligado.")).toBeVisible();
    await expect(quadro.getByLabel("Segredo do cliente")).toHaveValue("");
    await expect(quadro.getByLabel(/Aceitar só o login da empresa/)).toBeChecked();
    await semRolagemLateral(page);

    const rh = await (await browser.newContext()).newPage();
    await rh.goto("/entrar");
    await rh.getByLabel("E-mail").fill(emailDoRh);
    await rh.getByRole("button", { name: "Receber código" }).press("Enter");
    await expect(rh.getByRole("heading", { name: "Entrar pelo login da empresa" })).toBeFocused();
    await expect(rh.getByText("A empresa pode ver, no sistema dela, que você entrou")).toBeVisible();
    await semRolagemLateral(rh);
    provedor.email = `ninguem@${dominio}`;
    await rh.getByRole("button", { name: "Continuar" }).press("Enter");
    await expect(rh.getByText("este e-mail não está na lista do clube")).toBeVisible();
    await semRolagemLateral(rh);

    provedor.email = "";
    await rh.getByLabel("E-mail").fill(emailDoRh);
    await rh.getByRole("button", { name: "Usar o login da empresa" }).press("Enter");
    await rh.getByRole("button", { name: "Continuar" }).press("Enter");
    await expect(rh).toHaveURL(/\/clube$/);
    await rh.goto("/rh/empresa");
    await expect(rh.getByText(emailDoRh)).toBeVisible();

    await quadro.getByRole("button", { name: /Desligar o login/ }).click();
    await quadro.getByRole("button", { name: "Sim, desligar o login" }).press("Enter");
    await expect(quadro.getByText("Todos entram por código.")).toBeVisible();
  } finally {
    await provedor.fechar();
  }
});

test("sem login da empresa, a pessoa é levada de volta ao código", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByRole("button", { name: "Usar o login da empresa" }).click();
  await expect(page.getByText("Confira o e-mail.")).toBeVisible();
  await page.getByLabel("E-mail").fill("ana@aurora.example");
  await page.getByRole("button", { name: "Usar o login da empresa" }).click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page.getByText("Não há login da empresa para este e-mail.")).toBeVisible();
  await expect(page.getByLabel("E-mail")).toBeFocused();
  await semRolagemLateral(page);
});

test("o funcionário não abre a ligação com a folha", async ({ page }) => {
  await entrar(page, "ana@aurora.example");
  expect((await page.goto("/rh/folha"))?.status()).toBe(404);
});

/** CNPJ fictício e válido, diferente a cada execução. */
function cnpjNovo(numero: number): string {
  let cnpj = `LOGIN${numero.toString(36).toUpperCase().slice(-7)}`;
  for (const pesos of [[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]]) {
    const resto = pesos.reduce((soma, peso, i) => soma + (cnpj.charCodeAt(i) - 48) * peso, 0) % 11;
    cnpj += resto < 2 ? 0 : 11 - resto;
  }
  return cnpj;
}
