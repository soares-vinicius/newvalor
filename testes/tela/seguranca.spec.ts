import { expect, test } from "@playwright/test";

test("toda resposta leva as proteções do navegador", async ({ request }) => {
  for (const endereco of ["/entrar", "/autorizar", "/api/relatorio/2026-11", "/nao-existe"]) {
    const cabecalhos = (await request.get(endereco, { maxRedirects: 0 })).headers();
    expect(cabecalhos["content-security-policy"], endereco).toContain("frame-ancestors 'none'");
    expect(cabecalhos["x-frame-options"], endereco).toBe("DENY");
    expect(cabecalhos["x-content-type-options"], endereco).toBe("nosniff");
    expect(cabecalhos["x-powered-by"], endereco).toBeUndefined();
  }
});

test("as rotas de entrada da biblioteca ficam fechadas", async ({ request }) => {
  for (const rota of ["sign-in/email-otp", "email-otp/send-verification-otp", "sign-up/email", "oauth2/register", "token"]) {
    expect((await request.post(`/api/auth/${rota}`, { data: {} })).status(), rota).toBe(404);
  }
});
