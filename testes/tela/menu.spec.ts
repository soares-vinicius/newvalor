import { expect, test, type Page } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

const PERFIS = [
  { email: "ana@aurora.example", paginas: ["Promoções", "Favoritos", "Meus cupons", "Assistente de IA"] },
  { email: "rh@aurora.example", paginas: ["Promoções", "Colaboradores", "Painel", "Assistente de IA"] },
  { email: "parceiro@cantina.example", paginas: ["Lojas", "Promoções"] },
  { email: "admin@vantae.example", paginas: ["Empresas", "Marcas", "Promoções", "Equipe"] },
];

const menu = (page: Page) => page.getByRole("navigation", { name: "Menu" });

for (const { email, paginas } of PERFIS) {
  test(`${email} chega a todas as suas páginas pelo menu, no celular e no computador`, async ({ page }) => {
    await entrar(page, email);
    await expect(menu(page).getByRole("link")).toHaveText(paginas);
    for (const pagina of paginas) {
      await menu(page).getByRole("link", { name: pagina }).click();
      await expect(menu(page).getByRole("link", { name: pagina })).toHaveAttribute("aria-current", "page");
      await semRolagemLateral(page);
      // No celular, o menu fica preso embaixo da tela.
      const { y, height } = (await menu(page).boundingBox())!;
      expect(Math.round(y + height)).toBe(844);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    const { x, width } = (await menu(page).boundingBox())!;
    expect(x + width).toBeLessThanOrEqual(240);
    expect((await page.getByRole("main").boundingBox())!.x).toBeGreaterThanOrEqual(240);
  });
}
