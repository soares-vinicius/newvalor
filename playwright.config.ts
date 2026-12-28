import { defineConfig } from "@playwright/test";

const PORTA = 3100;
// Vale para o servidor e para os testes: quem volta do login da empresa precisa cair aqui, e não na porta de desenvolvimento.
process.env.SITE_URL = `http://localhost:${PORTA}`;

export default defineConfig({
  testDir: "testes/tela",
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORTA}`,
    viewport: { width: 390, height: 844 },
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
  },
  // Testa a versão final: rode "npm run build" antes.
  webServer: {
    command: `npm start -- --port ${PORTA}`,
    port: PORTA,
    reuseExistingServer: false,
  },
});
