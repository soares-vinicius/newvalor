import { expect, test } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

test("a pessoa filtra pelo teclado, e a busca vazia sugere outro caminho", async ({ page }) => {
  await entrar(page, "ana@aurora.example");
  await page.goto("/clube");
  await expect(page.getByRole("heading", { name: "Explorar" })).toBeVisible();
  const daCantina = page.getByRole("listitem").filter({ hasText: "15% no almoço" });
  const doMercado = page.getByRole("listitem").filter({ hasText: "10% nas compras do mês" });
  await expect(daCantina).toContainText("Cantina Exemplo");
  await expect(doMercado).toContainText("Santos");
  await semRolagemLateral(page);

  await page.getByLabel("Cidade").selectOption("Santos");
  await page.getByRole("button", { name: "Filtrar" }).press("Enter");
  await expect(daCantina).toHaveCount(0);
  await expect(doMercado).toBeVisible();
  await expect(page.getByLabel("Cidade")).toHaveValue("Santos");

  const categorias = page.getByRole("navigation", { name: "Categorias" });
  await categorias.getByRole("link", { name: "Alimentação" }).press("Enter");
  await expect(page.getByText("Nenhuma promoção com este filtro.")).toBeVisible();
  await expect(categorias.getByRole("link", { name: "Alimentação" })).toHaveAttribute("aria-current", "true");
  await expect(page.getByLabel("Cidade")).toHaveValue("Santos");
  await semRolagemLateral(page);
  await page.getByRole("link", { name: "Alimentação em todas as cidades" }).click();
  await expect(daCantina).toBeVisible();
  await expect(page.getByLabel("Cidade")).toHaveValue("");

  // Filtrar por cidade mantém a categoria escolhida.
  await page.getByLabel("Cidade").selectOption("São Paulo");
  await page.getByRole("button", { name: "Filtrar" }).press("Enter");
  await expect(page).toHaveURL(/categoria=alimentacao&.*cidade=S/);
  await expect(daCantina).toBeVisible();
});

test("busca pelo nome, escolhe a loja e muda a ordem, e os filtros se somam", async ({ page }) => {
  await entrar(page, "ana@aurora.example");
  await page.goto("/clube");
  const daCantina = page.getByRole("listitem").filter({ hasText: "15% no almoço" });
  const doMercado = page.getByRole("listitem").filter({ hasText: "10% nas compras do mês" });
  await page.getByLabel("Buscar").fill("almoco");
  await page.keyboard.press("Enter");
  await expect(doMercado).toHaveCount(0);
  await expect(daCantina).toBeVisible();
  await expect(page.getByLabel("Buscar")).toHaveValue("almoco");

  await page.getByLabel("Loja").selectOption("Mercado Exemplo");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page.getByText("Nenhuma promoção com este filtro.")).toBeVisible();
  await semRolagemLateral(page);
  await page.getByRole("link", { name: "Todas as categorias em todas as cidades, loja Mercado Exemplo" }).click();
  await expect(doMercado).toBeVisible();
  await expect(page.getByLabel("Buscar")).toHaveValue("");
  await page.getByRole("link", { name: "Limpar filtros" }).click();
  await expect(daCantina).toBeVisible();

  // Outros testes criam promoções ao mesmo tempo: só a posição entre estas duas importa.
  const cartoes = page.getByRole("listitem").filter({ hasText: /15% no almoço|10% nas compras do mês/ });
  await page.getByLabel("Ordenar por").selectOption("Maior desconto");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/ordem=maior-desconto/);
  await expect(cartoes.first()).toContainText("15% no almoço");
  await page.getByLabel("Ordenar por").selectOption("Menor desconto");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(cartoes.first()).toContainText("10% nas compras do mês");
  // A ordem continua ao trocar de categoria.
  await page.getByRole("navigation", { name: "Categorias" }).getByRole("link", { name: "Mercado" }).click();
  await expect(page.getByLabel("Ordenar por")).toHaveValue("menor-desconto");
});

test("o RH vê as mesmas promoções e o aviso de que não gera cupom", async ({ page }) => {
  await entrar(page, "rh@aurora.example");
  await expect(page.getByText("Só eles geram cupons.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "15% no almoço" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Colaboradores" })).toBeVisible();
  await semRolagemLateral(page);
});

test("endereço com parâmetros estranhos não quebra a página", async ({ page }) => {
  await entrar(page, "ana@aurora.example");
  await page.goto("/clube");
  const resposta = await page.goto("/clube?categoria=x&cidade=Lugar%20Nenhum&cidade=Outro&pagina=-3");
  expect(resposta?.status()).toBe(200);
  const daCantina = page.getByRole("listitem").filter({ hasText: "15% no almoço" });
  await expect(daCantina).toBeVisible();
  await page.goto("/clube?pagina=999");
  await page.getByRole("link", { name: "Anteriores" }).click();
  await expect(daCantina).toBeVisible();
});
