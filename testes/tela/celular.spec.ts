import { expect, test } from "@playwright/test";
import { entrar, semRolagemLateral } from "./apoio";

// O navegador reduzido, que o Playwright usa por padrão, nega notificações sempre.
test.use({ channel: "chromium" });

test("o site pode ser instalado: o navegador não aponta nenhum erro no manifesto", async ({ page, request }) => {
  await page.goto("/");
  const cdp = await page.context().newCDPSession(page);
  const { errors, data } = await cdp.send("Page.getAppManifest");
  expect(errors).toEqual([]);
  const manifesto = JSON.parse(data!) as { icons: { src: string }[] };
  for (const { src } of manifesto.icons) expect((await request.get(src)).headers()["content-type"], src).toBe("image/png");
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  // O navegador de teste abre sempre em aba anônima, onde nada pode ser instalado.
  expect(installabilityErrors.map(({ errorId }) => errorId).filter((id) => id !== "in-incognito")).toEqual([]);
});

test("o convite para instalar aparece, instala e pode ser dispensado", async ({ page }) => {
  await entrar(page, "ana@aurora.example");
  const convite = page.getByText("Vantaê na tela inicial");
  const oferecer = () =>
    page.evaluate(() => {
      const oferta = Object.assign(new Event("beforeinstallprompt"), { prompt: async () => ({ outcome: "dismissed" }) });
      dispatchEvent(oferta);
    });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(convite).toHaveCount(0);
  await oferecer();
  await expect(convite).toBeVisible();
  await semRolagemLateral(page);
  await page.getByRole("button", { name: "Instalar" }).click();
  await expect(convite).toHaveCount(0);

  await oferecer();
  await page.getByRole("button", { name: "Agora não" }).click();
  await page.reload();
  await oferecer();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(convite).toHaveCount(0);
  // Quem dispensou ainda encontra em Favoritos.
  await page.getByRole("link", { name: "Favoritos" }).click();
  await expect(convite).toBeVisible();
});

test("os avisos começam desligados, e a tela explica quando não dá para ligar", async ({ page, context }) => {
  await entrar(page, "ana@aurora.example");
  await context.grantPermissions(["notifications"]);
  await page.goto("/clube/favoritos");
  const regiao = page.getByRole("region", { name: "No celular" });
  await expect(regiao).toContainText("até 2 avisos por semana");
  await semRolagemLateral(page);
  // O navegador de teste não se registra no serviço de avisos: a tela não pode dizer que ligou.
  await regiao.getByRole("button", { name: "Ligar avisos neste aparelho" }).click();
  await expect(regiao.getByRole("status")).toContainText("Não deu certo");
  await expect(regiao.getByRole("button", { name: "Ligar avisos neste aparelho" })).toBeEnabled();

  await page.addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "denied" }));
  await page.reload();
  await expect(regiao.getByRole("status")).toContainText("bloqueados");
  await expect(regiao.getByRole("button", { name: /avisos/ })).toHaveCount(0);
});

test("o aparelho mostra o aviso que chega, mesmo sem saber qual é", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  await page.goto("/entrar");
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
  });
  const cdp = await context.newCDPSession(page);
  const registro = new Promise<string>((achou) =>
    cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => registrations[0] && achou(registrations[0].registrationId)),
  );
  await cdp.send("ServiceWorker.enable");
  await cdp.send("ServiceWorker.deliverPushMessage", {
    origin: new URL(page.url()).origin,
    registrationId: await registro,
    data: "",
  });
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const avisos = await (await navigator.serviceWorker.ready).getNotifications();
        return avisos.map(({ title, data }) => ({ title, data }));
      }),
    )
    .toEqual([{ title: "Novidades no clube", data: "/clube/favoritos" }]);
});
