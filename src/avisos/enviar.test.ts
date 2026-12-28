import { createPublicKey, verify } from "node:crypto";
import { beforeAll, expect, it } from "vitest";
import { assinatura, chavePublica, enderecoConhecido } from "./enviar";

beforeAll(() => {
  process.env.SITE_URL = "https://vantae.example";
  process.env.ENTRADA_SEGREDO = "segredo-usado-somente-nos-testes-0000";
});

it("só aceita os serviços de aviso dos navegadores", () => {
  for (const bom of [
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/abc",
    "https://db5p.notify.windows.com/w/?token=abc",
  ]) {
    expect(enderecoConhecido(bom), bom).toBe(true);
  }
  for (const ruim of [
    "",
    "http://fcm.googleapis.com/abc",
    "https://fcm.googleapis.com:8443/abc",
    "https://fcm.googleapis.com@interno.example/abc",
    "https://fcm.googleapis.com.interno.example/abc",
    "https://outrofcm.googleapis.com.example/abc",
    "https://outrofcm.googleapis.com/abc",
    "https://169.254.169.254/",
    `https://fcm.googleapis.com/${"a".repeat(1000)}`,
  ]) {
    expect(enderecoConhecido(ruim), ruim).toBe(false);
  }
});

it("assina um passe que o serviço consegue conferir com a chave pública", () => {
  const agora = Date.UTC(2026, 11, 28);
  const [, passe, publica] = assinatura("https://web.push.apple.com/abc", agora).match(/^vapid t=(\S+), k=(\S+)$/)!;
  expect(publica).toBe(chavePublica());
  const [cabecalho, dados, assinado] = passe!.split(".");
  expect(JSON.parse(Buffer.from(dados!, "base64url").toString())).toEqual({
    aud: "https://web.push.apple.com",
    exp: agora / 1000 + 12 * 3600,
    sub: "https://vantae.example",
  });
  const ponto = Buffer.from(publica!, "base64url");
  expect([ponto.length, ponto[0]]).toEqual([65, 4]);
  const key = createPublicKey({
    format: "jwk",
    key: { kty: "EC", crv: "P-256", x: ponto.subarray(1, 33).toString("base64url"), y: ponto.subarray(33).toString("base64url") },
  });
  const conferido = verify("sha256", Buffer.from(`${cabecalho}.${dados}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(assinado!, "base64url"));
  expect(conferido).toBe(true);
});
