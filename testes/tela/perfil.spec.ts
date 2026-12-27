import { expect, test } from "@playwright/test";
import { cpfDeTeste } from "../apoio/cpf";
import { codigoNovo, entrar, mensagensPara, semRolagemLateral } from "./apoio";

test("a pessoa preenche, corrige e apaga os próprios dados só com o teclado", async ({ page }) => {
  await entrar(page, "ana@aurora.example");
  await page.getByRole("link", { name: "Meu perfil" }).press("Enter");
  await expect(page.getByRole("link", { name: "Meu perfil" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("definition")).toHaveText(["ana@aurora.example", "Funcionário", "Empresa Aurora"]);
  await semRolagemLateral(page);

  const campo = (rotulo: string) => page.getByLabel(rotulo, { exact: true });
  await campo("Nome").fill("Ana Souza");
  await campo("Telefone com DDD").fill("123");
  await campo("CEP").fill("01001000");
  await campo("Rua ou avenida").fill("Rua Exemplo");
  await campo("Número").fill("10");
  await campo("Cidade").fill("São Paulo");
  await campo("Estado").selectOption("SP");
  await campo("Nome").press("Enter");
  await expect(page.getByText("Confira o telefone, com DDD.")).toBeVisible();
  await expect(campo("Telefone com DDD")).toBeFocused();
  await expect(campo("Rua ou avenida")).toHaveValue("Rua Exemplo");
  await expect(campo("Estado")).toHaveValue("SP");

  await campo("Telefone com DDD").fill("11912345678");
  await campo("Telefone com DDD").press("Enter");
  await expect(page.getByText("Dados salvos.")).toBeVisible();
  await page.reload();
  await expect(campo("Telefone com DDD")).toHaveValue("(11) 91234-5678");
  await expect(campo("CEP")).toHaveValue("01001-000");
  await expect(campo("Estado")).toHaveValue("SP");
  await page.getByRole("link", { name: "Promoções" }).click();
  await expect(page.getByText("Olá, Ana Souza! Você entrou pela Empresa Aurora.")).toBeVisible();

  await page.goto("/perfil");
  for (const rotulo of ["Nome", "Telefone com DDD", "CEP", "Rua ou avenida", "Número", "Cidade"]) await campo(rotulo).fill("");
  await campo("Estado").selectOption("");
  await campo("Nome").press("Enter");
  await expect(page.getByText("Dados salvos.")).toBeVisible();
  await page.goto("/clube");
  await expect(page.getByText("Olá,")).toHaveCount(0);
});

test("o CPF salvo mostra só o final, e o número inteiro não volta para a tela", async ({ page }) => {
  const cpf = cpfDeTeste(Date.now() % 1e9);
  await entrar(page, "ana@aurora.example");
  await page.goto("/perfil");
  await page.getByRole("textbox", { name: "CPF", exact: true }).fill("123");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Este CPF não é válido.")).toBeVisible();
  await page.getByRole("textbox", { name: "CPF", exact: true }).fill(cpf);
  await page.keyboard.press("Enter");
  await expect(page.getByText(`•••.•••.•••-${cpf.slice(-2)}`)).toBeVisible();
  await expect(page.getByLabel("Trocar por outro CPF")).toHaveValue("");
  await page.reload();
  await expect(page.getByText(`•••.•••.•••-${cpf.slice(-2)}`)).toBeVisible();
  expect(await page.content()).not.toContain(cpf);
  expect(page.url()).not.toContain(cpf);
  await page.getByRole("button", { name: "Apagar CPF" }).press("Enter");
  await expect(page.getByText("CPF apagado.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "CPF", exact: true })).toBeVisible();
});

test("a foto é cortada e reduzida antes de salvar, e pode ser apagada", async ({ page }) => {
  await entrar(page, "rh@aurora.example");
  await page.goto("/perfil");
  const grande = await page.screenshot({ fullPage: true }); // uma imagem PNG qualquer, não quadrada
  await page.getByLabel("Escolher foto").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: Buffer.from("não é foto") });
  await expect(page.getByText("Não conseguimos abrir este arquivo.")).toBeVisible();
  await page.getByLabel("Escolher foto").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: grande });
  await expect(page.getByText("Foto salva.")).toBeVisible();
  await page.reload();
  const foto = page.getByRole("img", { name: "Sua foto" });
  await expect(foto).toHaveAttribute("src", /^data:image\/jpeg;base64,/);
  expect(await foto.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([320, 320]);
  await semRolagemLateral(page);
  await page.getByRole("button", { name: "Apagar foto" }).press("Enter");
  await expect(page.getByText("Foto apagada.")).toBeVisible();
  await expect(foto).toHaveCount(0);
});

test("trocar o próprio e-mail pede os códigos dos dois endereços", async ({ page, browser }) => {
  const marca = Date.now();
  const atual = `leo-${marca}@aurora.example`;
  const novo = `leo.novo-${marca}@aurora.example`;
  const rh = await (await browser.newContext()).newPage();
  await entrar(rh, "rh@aurora.example");
  await rh.goto("/rh/colaboradores/novo");
  await rh.getByLabel("E-mail").fill(atual);
  await rh.getByLabel("CPF").fill(cpfDeTeste((marca + 57) % 1e9));
  await rh.keyboard.press("Enter");
  await expect(rh.getByText(`${atual} já pode entrar`)).toBeVisible();

  await entrar(page, atual);
  await page.getByRole("button", { name: "Aceitar e ativar minha conta" }).click();
  await expect(page.getByText("Você entrou pela")).toBeVisible();
  await page.goto("/perfil");
  const jaHavia = (await mensagensPara(atual)).length;
  await page.getByLabel("E-mail novo").fill(novo);
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Código enviado ao e-mail atual")).toBeFocused();
  const [doAtual, doNovo] = [await codigoNovo(atual, jaHavia), await codigoNovo(novo, 0)];
  await page.getByLabel("Código enviado ao e-mail atual").fill(doAtual);
  await page.getByLabel(`Código enviado a ${novo}`).fill(doNovo === "000000" ? "111111" : "000000");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Um dos códigos não confere")).toBeVisible();
  await semRolagemLateral(page);
  await page.getByLabel("Código enviado ao e-mail atual").fill(doAtual);
  await page.getByLabel(`Código enviado a ${novo}`).fill(doNovo);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/entrar$/);
  await entrar(page, novo);
  await page.goto("/perfil");
  await expect(page.getByRole("definition").first()).toHaveText(novo);
});

for (const [email, dados, comCpf] of [
  ["rh@aurora.example", ["Empresa (RH)", "Empresa Aurora", "11.222.333/0001-81"], false],
  ["parceiro@cantina.example", ["Parceiro", "Cantina Exemplo", "EX.EMP.LO0/0001-54"], false],
  ["admin@vantae.example", ["Equipe Vantaê"], true],
] as const) {
  test(`${email} abre o próprio perfil`, async ({ page }) => {
    await entrar(page, email);
    await page.getByRole("link", { name: "Meu perfil" }).click();
    await expect(page.getByRole("definition")).toHaveText([email, ...dados]);
    await expect(page.getByRole("textbox", { name: "CPF", exact: true })).toHaveCount(comCpf ? 1 : 0);
    await semRolagemLateral(page);
  });
}

test("quem não entrou vai para a entrada", async ({ page }) => {
  await page.goto("/perfil");
  await expect(page).toHaveURL(/\/entrar$/);
});
