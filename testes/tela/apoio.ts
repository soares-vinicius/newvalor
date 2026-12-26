import { mkdir, readFile, rmdir } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";

type Mensagem = { para: string; assunto: string; texto: string };

export async function mensagensPara(email: string): Promise<Mensagem[]> {
  const caixa = await readFile(".emails/caixa.jsonl", "utf8").catch(() => "");
  return caixa
    .split("\n")
    .filter(Boolean)
    .map((linha) => JSON.parse(linha) as Mensagem)
    .filter(({ para }) => para === email);
}

/** Espera chegar uma mensagem além das que já havia e devolve o código dela. */
export async function codigoNovo(email: string, jaHavia: number): Promise<string> {
  let codigo: string | undefined;
  await expect(async () => {
    const mensagens = await mensagensPara(email);
    expect(mensagens.length).toBeGreaterThan(jaHavia);
    codigo = mensagens.at(-1)!.assunto.match(/\d{6}/)?.[0];
    expect(codigo).toBeDefined();
  }).toPass({ timeout: 5000 });
  return codigo!;
}

/**
 * Só o código mais recente vale. Sem esta fila, dois testes simultâneos com o mesmo e-mail anulariam o código um do outro.
 * O Playwright apaga test-results no início, então uma fila abandonada não passa para a próxima execução.
 */
export async function naVezDe(email: string, executar: () => Promise<void>) {
  const vez = `test-results/entrada-${email}`;
  await mkdir("test-results", { recursive: true });
  await expect(() => mkdir(vez)).toPass({ timeout: 20_000, intervals: [50] });
  try {
    await executar();
  } finally {
    await rmdir(vez);
  }
}

export async function entrar(page: Page, email: string) {
  await naVezDe(email, () => pedirEUsarCodigo(page, email));
}

async function pedirEUsarCodigo(page: Page, email: string) {
  const jaHavia = (await mensagensPara(email)).length;
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("button", { name: "Receber código" }).click();
  await page.getByLabel("Código").fill(await codigoNovo(email, jaHavia));
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).not.toHaveURL(/\/entrar$/);
}

export async function semRolagemLateral(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
}
