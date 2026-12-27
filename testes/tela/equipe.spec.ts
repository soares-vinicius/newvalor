import { expect, test } from "@playwright/test";
import { entrar, mensagensPara, semRolagemLateral } from "./apoio";

const novaAba = async (browser: import("@playwright/test").Browser) =>
  (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();

test("um Admin chama outra pessoa para a equipe e depois retira o acesso dela", async ({ page, browser }) => {
  const email = `dev-${Date.now()}@vantae.example`;
  await entrar(page, "admin@vantae.example");
  await page.getByRole("link", { name: "Equipe" }).click();
  await expect(page.getByText("É você.")).toBeVisible();

  await page.getByLabel("E-mail da pessoa").fill("rh@aurora.example");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Este e-mail já tem acesso")).toBeVisible();
  await page.getByLabel("E-mail da pessoa").fill(email);
  await page.keyboard.press("Enter");
  await expect(page.getByText(`Convite enviado para ${email}`)).toBeVisible();
  expect(await mensagensPara(email)).toHaveLength(1);
  await semRolagemLateral(page);

  const pessoa = await novaAba(browser);
  await entrar(pessoa, email);
  await expect(pessoa.getByRole("heading", { name: "Cadastrar empresa" })).toBeVisible();

  const retirar = page.getByRole("button", { name: `Retirar acesso: ${email}` });
  await retirar.press("Enter");
  await expect(page.getByRole("button", { name: "Sim, retirar acesso" })).toBeFocused();
  await page.getByRole("button", { name: "Cancelar" }).press("Enter");
  await expect(retirar).toBeFocused();
  await retirar.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Acesso retirado.")).toBeFocused();
  await expect(retirar).toHaveCount(0);
  await pessoa.goto("/admin/empresas");
  await expect(pessoa).toHaveURL(/\/entrar$/);
});

test("a equipe edita marca e loja, e encerra uma promoção", async ({ page, browser }) => {
  test.slow(); // cadastra marca, loja e promoção pela tela
  const agora = Date.now();
  const marca = `Livraria ${agora}`;
  const titulo = `20% em livros ${agora}`;
  await entrar(page, "admin@vantae.example");
  await page.goto("/admin/marcas");
  await page.getByLabel("Nome da marca").fill(marca);
  await page.getByLabel("CNPJ").fill("11.222.333/0001-81");
  await page.getByLabel("E-mail do Parceiro").fill(`livros-${agora}@livraria.example`);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Convite enviado")).toBeVisible();

  const parceiro = await novaAba(browser);
  await entrar(parceiro, `livros-${agora}@livraria.example`);
  await parceiro.getByLabel("Nome da loja").fill("Sentro");
  await parceiro.getByLabel("Cidade").fill("Santos");
  await parceiro.keyboard.press("Enter");
  await expect(parceiro.getByText("Código da loja Sentro:")).toBeVisible();
  await parceiro.goto("/parceiro/promocoes/nova");
  await parceiro.getByLabel("Nome da promoção").fill(titulo);
  await parceiro.getByLabel("Categoria").selectOption("Outros");
  await parceiro.getByLabel("Desconto em %").fill("20");
  await parceiro.getByLabel("Vale até o dia").fill("2099-12-31");
  await parceiro.getByLabel("Total de cupons").fill("100");
  await parceiro.getByRole("button", { name: "Enviar para aprovação" }).click();
  await expect(parceiro.getByText("Em análise")).toBeVisible();

  await page.goto("/admin/marcas");
  await page.getByRole("link", { name: `Editar: ${marca}` }).click();
  await expect(page.getByLabel("CNPJ")).toHaveValue("11.222.333/0001-81");
  await semRolagemLateral(page);
  await page.getByRole("link", { name: "Editar loja: Sentro" }).click();
  await page.getByLabel("Nome da loja").fill("Centro");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Mudanças salvas.")).toBeVisible();
  await semRolagemLateral(page);
  await page.getByRole("link", { name: "Voltar para a marca" }).click();
  await expect(page.getByRole("heading", { name: "Centro" })).toBeVisible();
  await page.getByLabel("Nome da marca").fill(`${marca} Editora`);
  await page.getByLabel("E-mail do Parceiro").fill(`outra-${agora}@livraria.example`);
  await page.keyboard.press("Enter");
  await expect(page.getByText("o Parceiro anterior já saiu")).toBeVisible();
  await expect(page.getByLabel("Nome da marca")).toHaveValue(`${marca} Editora`);
  await parceiro.goto("/parceiro");
  await expect(parceiro).toHaveURL(/\/entrar$/);

  await page.goto("/admin/promocoes");
  await page.getByRole("button", { name: `Aprovar: ${titulo}` }).click();
  await expect(page.getByText(`Promoção aprovada: ${titulo}`)).toBeVisible();
  await page.getByRole("link", { name: "Ver todas as promoções" }).click();
  const item = page.getByRole("listitem").filter({ hasText: titulo });
  await expect(item.getByText("No ar")).toBeVisible();

  await item.getByRole("link", { name: `Editar: ${titulo}` }).click();
  await expect(page.getByText("A mudança vale assim que você salvar.")).toBeVisible();
  await page.getByLabel("Desconto em %").fill("0");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Use um número inteiro de 1 a 100.")).toBeVisible();
  await expect(page.getByLabel("Desconto em %")).toBeFocused();
  await page.getByLabel("Desconto em %").fill("35");
  await semRolagemLateral(page);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(item.getByText("Outros, 35% de desconto")).toBeVisible();
  await expect(item.getByText("No ar")).toBeVisible();

  await item.getByRole("button", { name: "Pausar" }).click();
  await expect(item.getByText("Pausada", { exact: true })).toBeVisible();
  await item.getByRole("button", { name: "Encerrar" }).click();
  await semRolagemLateral(page);
  await item.getByRole("button", { name: "Sim, encerrar" }).click();
  await expect(item.getByText("Encerrada", { exact: true })).toBeVisible();
  await expect(item.getByRole("button")).toHaveCount(0);
});

test("a equipe edita e suspende uma empresa, e o RH perde o acesso", async ({ page, browser }) => {
  const agora = Date.now();
  const email = `rh-${agora}@suspensa.example`;
  // CNPJ fictício e diferente a cada execução.
  let cnpj = `SUS${agora.toString(36).toUpperCase().slice(-8)}0`.padEnd(12, "0");
  for (const pesos of [[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]]) {
    const resto = pesos.reduce((soma, peso, i) => soma + (cnpj.charCodeAt(i) - 48) * peso, 0) % 11;
    cnpj += resto < 2 ? 0 : 11 - resto;
  }
  await entrar(page, "admin@vantae.example");
  await page.getByLabel("Nome da empresa").fill(`Empresa ${agora}`);
  await page.getByLabel("CNPJ").fill(cnpj);
  await page.getByLabel("E-mail do RH").fill(email);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Convite enviado")).toBeVisible();
  const rh = await novaAba(browser);
  await entrar(rh, email);

  await page.getByRole("link", { name: `Editar: Empresa ${agora}` }).click();
  // A lista também tem um campo CNPJ: espera a página de edição abrir.
  await expect(page.getByRole("heading", { name: "Editar empresa" })).toBeVisible();
  await page.getByLabel("CNPJ").fill("11.222.333/0001-81");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Já existe uma empresa com este CNPJ")).toBeVisible();
  await page.getByLabel("CNPJ").fill(cnpj);
  await page.getByLabel("Nome da empresa").fill(`Grupo ${agora}`);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Mudanças salvas.")).toBeVisible();
  await semRolagemLateral(page);
  await page.getByRole("link", { name: "Voltar para as empresas" }).click();
  await page.getByRole("button", { name: `Suspender: Grupo ${agora}` }).click();
  await expect(page.getByRole("button", { name: `Reativar: Grupo ${agora}` })).toBeVisible();
  await semRolagemLateral(page);
  await rh.goto("/rh/colaboradores");
  await expect(rh).toHaveURL(/\/entrar$/);
});

test("só a equipe abre as páginas de Admin", async ({ page }) => {
  await entrar(page, "parceiro@cantina.example");
  for (const alheia of ["/admin/equipe", "/admin/promocoes/todas", "/admin/promocoes/x", "/admin/empresas/x", "/admin/marcas/x", "/admin/marcas/x/lojas/y"]) {
    expect((await page.goto(alheia))?.status(), alheia).toBe(404);
  }
});
