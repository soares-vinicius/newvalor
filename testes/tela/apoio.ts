import { readFile } from "node:fs/promises";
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

export async function entrar(page: Page, email: string) {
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
