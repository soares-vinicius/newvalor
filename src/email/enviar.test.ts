import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { enviarEmail, tentarEnviar } from "./enviar";

const MENSAGEM = { para: "ana@aurora.example", assunto: "Seu código", texto: "Use o código 123456." };
const resposta = (status: number, corpo: object = {}) => new Response(JSON.stringify(corpo), { status });
const rede = vi.fn<typeof fetch>();
let pasta: string;

beforeEach(async () => {
  pasta = await mkdtemp(path.join(tmpdir(), "vantae-email-"));
  rede.mockReset();
  vi.stubGlobal("fetch", rede);
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  vi.stubEnv("RESEND_CHAVE", "re_teste");
  vi.stubEnv("EMAIL_REMETENTE", "acesso@vantae.example");
  vi.stubEnv("EMAIL_PASTA_LOCAL", pasta);
  vi.stubEnv("DEMONSTRACAO", "");
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(pasta, { recursive: true, force: true });
});

const gravadas = () => readFile(path.join(pasta, "caixa.jsonl"), "utf8").catch(() => "");
const chaves = () => rede.mock.calls.map(([, pedido]) => new Headers(pedido?.headers).get("idempotency-key"));
async function tentar() {
  const envio = tentarEnviar(MENSAGEM);
  await vi.runAllTimersAsync();
  return envio;
}

it("com a chave, envia pelo serviço e não grava na pasta", async () => {
  rede.mockResolvedValue(resposta(200, { id: "1" }));
  await enviarEmail(MENSAGEM);
  const [endereco, pedido] = rede.mock.calls[0]!;
  expect(endereco).toBe("https://api.resend.com/emails");
  expect(new Headers(pedido?.headers).get("authorization")).toBe("Bearer re_teste");
  expect(JSON.parse(String(pedido?.body))).toEqual({
    from: "Vantaê <acesso@vantae.example>",
    to: ["ana@aurora.example"],
    subject: "Seu código",
    text: "Use o código 123456.",
  });
  expect(await gravadas()).toBe("");
});

it("sem a chave, grava na pasta local", async () => {
  vi.stubEnv("RESEND_CHAVE", "");
  await enviarEmail(MENSAGEM);
  expect(JSON.parse(await gravadas())).toEqual(MENSAGEM);
  expect(rede).not.toHaveBeenCalled();
});

it("na demonstração nada é enviado, mesmo com a chave", async () => {
  vi.stubEnv("DEMONSTRACAO", "1");
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(await tentar()).toBe(false);
  expect(rede).not.toHaveBeenCalled();
});

it.each([
  ["limite por segundo", () => Promise.resolve(resposta(429, { name: "rate_limit_exceeded" }))],
  ["serviço fora do ar", () => Promise.resolve(resposta(503, { name: "service_unavailable" }))],
  ["pedido igual em andamento", () => Promise.resolve(resposta(409, { name: "concurrent_idempotent_requests" }))],
  ["queda da rede", () => Promise.reject(new TypeError("fetch failed"))],
])("tenta de novo com a mesma chave de repetição: %s", async (_, falha) => {
  rede.mockImplementationOnce(falha).mockResolvedValueOnce(resposta(200));
  expect(await tentar()).toBe(true);
  expect(rede).toHaveBeenCalledTimes(2);
  expect(chaves()[0]).toBeTruthy();
  expect(chaves()[1]).toBe(chaves()[0]);
});

it("desiste depois de três tentativas", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  rede.mockImplementation(async () => resposta(500));
  expect(await tentar()).toBe(false);
  expect(rede).toHaveBeenCalledTimes(3);
});

it.each([
  [403, "validation_error"],
  [429, "daily_quota_exceeded"],
  [429, "monthly_quota_exceeded"],
])("não insiste em recusa definitiva (%i %s), e o registro não traz o endereço nem o código", async (status, name) => {
  const registro = vi.spyOn(console, "error").mockImplementation(() => {});
  rede.mockImplementation(async () => resposta(status, { name, message: `Recusado: ${MENSAGEM.para}` }));
  expect(await tentar()).toBe(false);
  expect(rede).toHaveBeenCalledTimes(1);
  const escrito = registro.mock.calls.flat().join(" ");
  expect(escrito).toContain(`${status} ${name}`);
  expect(escrito).not.toMatch(/ana@|123456|re_teste/);
});

it("cada mensagem tem a sua chave de repetição", async () => {
  rede.mockImplementation(async () => resposta(200));
  await enviarEmail(MENSAGEM);
  await enviarEmail(MENSAGEM);
  expect(new Set(chaves()).size).toBe(2);
});
