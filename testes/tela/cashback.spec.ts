import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import pg from "pg";
import { entrar, semRolagemLateral } from "./apoio";

// Fora da demonstração ninguém cria cashback pela tela, então o teste grava a promoção e o cupom usado direto no banco local.
test("a pessoa vê o saldo fictício e simula o resgate uma vez", async ({ page }) => {
  process.loadEnvFile(".env.local");
  const dono = new pg.Client({ connectionString: process.env.BANCO_URL_DONO });
  await dono.connect();
  const titulo = `Saldo de volta ${Date.now()}`;
  const codigo = createHash("sha256").update(titulo).digest("hex").slice(0, 12).toUpperCase();
  try {
    await dono.query(
      `WITH o AS (
         INSERT INTO oferta (marca_id, titulo, categoria, tipo, cashback_percent, inicio, fim, limite_total, limite_por_pessoa, situacao)
         SELECT id, $1, 'casa', 'cashback', 10, now(), now() + interval '1 day', 9, 9, 'pausada' FROM marca WHERE nome = 'Mercado Exemplo'
         RETURNING id, marca_id
       )
       INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) SELECT o.id, l.id, l.marca_id FROM o JOIN loja l USING (marca_id)`,
      [titulo],
    );
    await dono.query(
      `INSERT INTO cupom (empresa_id, colaborador_id, oferta_id, codigo, tipo, cashback_percent, situacao, expira_em, usado_em, loja_id, cashback_centavos)
       SELECT c.empresa_id, c.id, ol.oferta_id, $2, 'cashback', 10, 'usado', now(), now(), ol.loja_id, 1234
         FROM colaborador c, oferta_loja ol JOIN oferta o ON o.id = ol.oferta_id WHERE c.email = 'ana@aurora.example' AND o.titulo = $1 LIMIT 1`,
      [titulo, codigo],
    );
    await entrar(page, "ana@aurora.example");
    await page.goto("/clube/cupons");
    const cashback = page.getByRole("region", { name: "Seu cashback" });
    await expect(cashback).toContainText("nenhum dinheiro é pago");
    await expect(cashback.getByRole("listitem").filter({ hasText: titulo })).toContainText("No saldo");
    await semRolagemLateral(page);
    await cashback.getByRole("button", { name: "Simular resgate" }).press("Enter");
    await expect(cashback.getByRole("status")).toContainText(/Resgate simulado de R\$\s12,34/);
    await expect(cashback.getByRole("status")).toBeFocused();
    await expect(cashback.getByRole("button")).toHaveCount(0);
    await expect(cashback.getByRole("listitem").filter({ hasText: titulo })).toContainText("Resgatado em");
  } finally {
    await dono.query("DELETE FROM cupom WHERE codigo = $1", [codigo]);
    await dono.query("DELETE FROM oferta_loja WHERE oferta_id = (SELECT id FROM oferta WHERE titulo = $1)", [titulo]);
    await dono.query("DELETE FROM oferta WHERE titulo = $1", [titulo]);
    await dono.end();
  }
});
