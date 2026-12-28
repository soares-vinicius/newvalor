import { expect, test, type Page } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

const SAO_PAULO = { latitude: -23.5505, longitude: -46.6333 };
const MANAUS = { latitude: -3.119, longitude: -60.0217 };
const EXEMPLO = "O que vale perto de mim por até R$ 50?";

const resposta = (page: Page) => page.getByRole("region", { name: "Resposta" });
const abrir = async (page: Page) => {
  await entrar(page, "ana@aurora.example");
  await page.getByRole("link", { name: "Pergunte ao assistente" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Assistente" })).toBeVisible();
};
const perguntar = async (page: Page, pergunta: string) => {
  await page.getByLabel("Sua pergunta").fill(pergunta);
  await page.keyboard.press("Enter");
};

test("responde o que vale perto e até um valor, sem a posição sair do aparelho", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(SAO_PAULO);
  await abrir(page);
  await semRolagemLateral(page);
  const enviados: string[] = [];
  page.on("request", (pedido) => enviados.push(decodeURIComponent(pedido.url()) + (pedido.postData() ?? "")));

  await page.getByRole("button", { name: EXEMPLO }).press("Enter");
  await expect(resposta(page).getByText("perto de você (São Paulo), até R$ 50,00")).toBeVisible();
  const almoco = resposta(page).getByRole("link", { name: "15% no almoço" });
  await expect(almoco).toBeVisible();
  await expect(resposta(page).getByText("A partir de R$ 28,90")).toBeVisible();
  await semRolagemLateral(page);
  expect(enviados.some((enviado) => enviado.includes("São Paulo"))).toBe(true);
  expect(enviados.filter((enviado) => enviado.includes("23.55") || enviado.includes("46.63"))).toEqual([]);

  // A resposta continua lá ao voltar da promoção, e a pergunta nunca aparece no endereço.
  await almoco.click();
  await expect(page.getByText("A partir de R$ 28,90, já com a vantagem.")).toBeVisible();
  await page.goBack();
  await expect(almoco).toBeVisible();
  await expect(page).toHaveURL(/\/clube\/perguntar$/);
});

test("entende o que a pessoa escreve e diz quando não acha", async ({ page }) => {
  await abrir(page);
  await perguntar(page, "tem mercado em santos?");
  await expect(resposta(page).getByText("Procurei por: Mercado, em Santos.")).toBeVisible();
  await expect(resposta(page).getByRole("link", { name: "10% nas compras do mês" })).toBeVisible();

  await perguntar(page, "tapete voador");
  await expect(resposta(page).getByText("Não achei nenhuma promoção.")).toBeVisible();
  await expect(resposta(page).getByRole("link", { name: "Quero esta loja aqui" })).toBeVisible();

  await perguntar(page, "Quanto eu já economizei?");
  await expect(resposta(page).getByText("Você já economizou R$")).toBeVisible();

  await perguntar(page, "oi");
  await expect(resposta(page).getByText("Não entendi a pergunta.")).toBeVisible();
  await semRolagemLateral(page);
});

test("sem permissão de localização, pede a cidade", async ({ page }) => {
  await abrir(page);
  await perguntar(page, EXEMPLO);
  await expect(resposta(page).getByText("Sem permissão para usar a localização.")).toBeVisible();
});

test("longe de tudo, diz a cidade mais próxima", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation(MANAUS);
  await abrir(page);
  await perguntar(page, EXEMPLO);
  await expect(resposta(page).getByText("Nenhuma promoção a até 50 km de você.")).toBeVisible();
  await semRolagemLateral(page);
});

test("o filtro de preço também fica no Explorar", async ({ page }) => {
  await entrar(page, "ana@aurora.example");
  await page.goto("/clube");
  await page.getByLabel("Pagar até (R$)").fill("50");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/ate=50/);
  await expect(page.getByRole("link", { name: "15% no almoço" })).toBeVisible();
  await expect(page.getByRole("link", { name: "10% nas compras do mês" })).toHaveCount(0);
  await semRolagemLateral(page);
});

test("só o funcionário tem o assistente", async ({ page }) => {
  await entrar(page, "rh@aurora.example");
  expect((await page.goto("/clube/perguntar"))!.status()).toBe(404);
});
