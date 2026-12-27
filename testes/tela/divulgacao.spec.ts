import { expect, test, type Page } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

const FOTO = "public/fotos/alimentacao.webp";

/** Carregou de verdade: uma imagem recusada pelo servidor fica com largura zero. */
const largura = (page: Page, alt: string) =>
  page.getByRole("img", { name: alt }).evaluate((imagem: HTMLImageElement) => imagem.decode().then(() => imagem.naturalWidth));

async function aprovar(equipe: Page, titulo: string) {
  await equipe.goto("/admin/promocoes");
  await equipe.getByRole("button", { name: `Aprovar: ${titulo}`, exact: true }).click();
  await expect(equipe.getByText(`Promoção aprovada: ${titulo}`)).toBeVisible();
}

test("o Parceiro divulga com imagem e código, a pessoa pega o código, e a mudança espera a equipe", async ({ page, browser }) => {
  test.slow(); // três perfis e um visitante
  const celular = { viewport: { width: 390, height: 844 } };
  const titulo = `Massas ${Date.now()}`;
  const foto = `Prato de ${titulo}`;
  await entrar(page, "parceiro@cantina.example");
  await page.goto("/parceiro/promocoes/nova");
  await page.getByLabel("Nome da promoção").fill(titulo);
  await page.getByLabel("Descrição", { exact: true }).fill("Vale no jantar.\nNão inclui bebidas.");
  await page.getByLabel("Categoria").selectOption("Alimentação");
  await page.getByLabel("Desconto em %").fill("15");
  await page.getByLabel("Vale até o dia").fill("2099-12-31");
  await expect(page.getByLabel("Código promocional", { exact: true })).toBeHidden();
  await page.getByRole("radio", { name: /Código promocional da sua marca/ }).check();
  await expect(page.getByLabel("Cupons por pessoa")).toBeHidden();
  await page.getByLabel("Código promocional", { exact: true }).fill("MASSA 15");
  await page.getByLabel("Total de cupons").fill("100");
  await page.getByLabel("Escolher imagem").setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("texto") });
  await expect(page.getByText("Não conseguimos abrir este arquivo.")).toBeVisible();
  await page.getByLabel("Escolher imagem").setInputFiles(FOTO);
  await expect(page.getByRole("img", { name: "Prévia da imagem" })).toBeVisible();
  await page.getByLabel("O que a imagem mostra").fill(foto);
  await page.getByLabel("Etiquetas").fill("#Massas, família");
  await page.getByRole("checkbox", { name: /Abrir uma página para todos/ }).check();
  await page.getByLabel("Título para buscadores").fill(`Massas com 15% ${titulo}`);
  await page.getByRole("button", { name: "Enviar para aprovação" }).click();

  // Depois do erro, nada se perde: nem a imagem, nem o que foi marcado.
  await expect(page.getByText("sem espaço.")).toBeVisible();
  await expect(page.getByLabel("Código promocional", { exact: true })).toBeFocused();
  await expect(page.getByRole("img", { name: "Prévia da imagem" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Abrir uma página para todos/ })).toBeChecked();
  await expect(page.getByLabel("Etiquetas")).toHaveValue("#Massas, família");
  await semRolagemLateral(page);
  await page.getByLabel("Código promocional", { exact: true }).fill("MASSA15");
  await page.getByRole("button", { name: "Enviar para aprovação" }).click();
  const minha = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: titulo }) });
  await expect(minha).toContainText("MASSA15");
  expect(await largura(page, foto)).toBe(960);
  await semRolagemLateral(page);

  const equipe = await (await browser.newContext(celular)).newPage();
  await entrar(equipe, "admin@vantae.example");
  await equipe.goto("/admin/promocoes");
  expect(await largura(equipe, foto)).toBe(960);
  await semRolagemLateral(equipe);
  await aprovar(equipe, titulo);

  const ana = await (await browser.newContext(celular)).newPage();
  await entrar(ana, "ana@aurora.example");
  await ana.getByRole("link", { name: titulo }).click();
  await expect(ana.getByText("Não inclui bebidas.")).toBeVisible();
  await expect(ana.getByRole("list", { name: "Etiquetas" })).toContainText("família");
  await expect(ana.getByText("MASSA15")).toHaveCount(0);
  await semRolagemLateral(ana);
  await ana.getByRole("button", { name: "Pegar código" }).click();
  await expect(ana.getByRole("listitem").filter({ hasText: titulo })).toContainText("MASSA15");
  await semRolagemLateral(ana);
  // Na lista de promoções, ela continua com a etiqueta.
  await ana.goto("/clube");
  await expect(ana.getByRole("listitem").filter({ hasText: titulo })).toContainText("Resgatado");
  await semRolagemLateral(ana);

  // Quem não entrou abre a página pública, mas não vê o código.
  await page.reload();
  const endereco = (await minha.getByRole("link", { name: "Ver página pública" }).getAttribute("href"))!;
  const visitante = await (await browser.newContext(celular)).newPage();
  await visitante.goto(endereco);
  await expect(visitante).toHaveTitle(`Massas com 15% ${titulo} | Vantaê`);
  await expect(visitante.locator('meta[name="description"]')).toHaveAttribute("content", "Vale no jantar. Não inclui bebidas.");
  await expect(visitante.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/api\/imagens\//);
  await expect(visitante.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${endereco}$`));
  expect(await largura(visitante, foto)).toBe(960);
  expect(await visitante.content()).not.toContain("MASSA15");
  await semRolagemLateral(visitante);
  expect(await (await visitante.request.get("/sitemap.xml")).text()).toContain(endereco);

  // A mudança espera a equipe, e a versão atual continua no ar.
  await minha.getByRole("link", { name: "Editar" }).click();
  await expect(page.getByLabel("Nome da promoção")).toHaveValue(titulo);
  await expect(page.getByRole("radio")).toHaveCount(0);
  await page.getByLabel("Desconto em %").fill("25");
  await page.getByRole("button", { name: "Tirar imagem" }).click();
  await page.getByRole("button", { name: "Enviar para aprovação" }).click();
  await expect(minha).toContainText("Sua mudança está em análise");
  await expect(minha).toContainText("15% de desconto");
  await semRolagemLateral(page);
  await visitante.reload();
  await expect(visitante.getByText("15% de desconto")).toBeVisible();

  await equipe.goto("/admin/promocoes");
  const naFila = equipe.getByRole("listitem").filter({ has: equipe.getByRole("heading", { name: titulo }) });
  await expect(naFila).toContainText("Mudança em promoção já aprovada.");
  await expect(naFila.getByText("Desconto: antes era")).toContainText("15%");
  await expect(naFila.getByText(/^Imagem: antes era/)).toBeVisible();
  await semRolagemLateral(equipe);
  await aprovar(equipe, titulo);
  await visitante.reload();
  await expect(visitante.getByText("25% de desconto")).toBeVisible();
  await expect(visitante.getByRole("img", { name: foto })).toHaveCount(0);

  // Desistir de uma mudança não mexe no que está no ar.
  await page.reload();
  await minha.getByRole("link", { name: "Editar" }).click();
  await page.getByLabel("Desconto em %").fill("30");
  await page.getByRole("button", { name: "Enviar para aprovação" }).click();
  await minha.getByRole("button", { name: "Desistir da mudança" }).click();
  await expect(minha).not.toContainText("Sua mudança");
  await expect(minha).toContainText("25% de desconto");
  await minha.getByRole("button", { name: "Pausar" }).click();
  await expect(minha).toContainText("Pausada");
  expect((await visitante.reload())?.status()).toBe(404);
});

test("o QR code do cupom abre o caixa com o código preenchido", async ({ page }) => {
  await page.goto("/loja#cupom=A1B2C3D4E5F6");
  await expect(page.getByLabel("Código do cupom")).toHaveValue("A1B2C3D4E5F6");
  await expect(page).toHaveURL(/\/loja$/);
});

test("promoção que não é pública não abre para quem não entrou", async ({ page, browser }) => {
  await entrar(page, "ana@aurora.example");
  const id = (await page.getByRole("link", { name: "10% nas compras do mês" }).getAttribute("href"))!.split("/").at(-1);
  const visitante = await (await browser.newContext()).newPage();
  expect((await visitante.goto(`/promocao/${id}`))?.status()).toBe(404);
  await expect(visitante.getByText("Esta promoção não está disponível")).toBeVisible();
});
