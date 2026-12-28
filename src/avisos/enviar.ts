import { createECDH, createPrivateKey, sign } from "node:crypto";
import { variavel } from "@/config/ambiente";
import { hmac } from "@/entrada/autenticacao";

// Web Push com o que o Node já tem. O aviso sai vazio, sem texto nenhum: quem o recebe, public/sw.js,
// pergunta ao site o que mostrar. Assim o Google ou a Apple não ficam sabendo do que a pessoa gosta.

/** Só estes serviços: sem a lista, alguém poderia fazer o servidor chamar um endereço qualquer. */
const SERVICOS = ["fcm.googleapis.com", "push.services.mozilla.com", "push.apple.com", "notify.windows.com"];

export function enderecoConhecido(endereco: string): boolean {
  const url = URL.parse(endereco);
  if (url?.protocol !== "https:" || url.port || url.username || url.password || endereco.length > 1000) return false;
  return SERVICOS.some((servico) => url.hostname === servico || url.hostname.endsWith(`.${servico}`));
}

/** Sai do ENTRADA_SEGREDO, sem segredo novo para guardar. Se ele mudar, cada pessoa liga os avisos de novo. */
function chaves() {
  const curva = createECDH("prime256v1");
  curva.setPrivateKey(hmac("avisos", "chave"));
  return { publica: curva.getPublicKey(), privada: curva.getPrivateKey() };
}

/** O navegador guarda esta chave e só aceita avisos assinados com a privada. */
export const chavePublica = (): string => chaves().publica.toString("base64url");

const emBase64 = (dados: object) => Buffer.from(JSON.stringify(dados)).toString("base64url");

/** RFC 8292: um passe assinado, válido por 12 horas e só para aquele serviço. */
export function assinatura(endereco: string, agora = Date.now()): string {
  const { publica, privada } = chaves();
  const key = createPrivateKey({
    format: "jwk",
    key: {
      kty: "EC",
      crv: "P-256",
      x: publica.subarray(1, 33).toString("base64url"),
      y: publica.subarray(33).toString("base64url"),
      d: privada.toString("base64url"),
    },
  });
  const passe = `${emBase64({ typ: "JWT", alg: "ES256" })}.${emBase64({
    aud: new URL(endereco).origin,
    exp: Math.floor(agora / 1000) + 12 * 3600,
    sub: variavel("SITE_URL"),
  })}`;
  const assinado = sign("sha256", Buffer.from(passe), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
  return `vapid t=${passe}.${assinado}, k=${publica.toString("base64url")}`;
}

/** "sumiu": a pessoa desinstalou, limpou o navegador ou retirou a permissão. */
export async function enviarAviso(endereco: string): Promise<"enviado" | "sumiu" | "falhou"> {
  try {
    const { ok, status } = await fetch(endereco, {
      method: "POST",
      // Aparelho desligado por mais de um dia não recebe: a novidade continua no site.
      headers: { Authorization: assinatura(endereco), TTL: "86400", Urgency: "normal" },
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    });
    if (ok) return "enviado";
    if (status === 404 || status === 410) return "sumiu";
    console.error("O serviço de avisos recusou o envio:", status);
  } catch (erro) {
    console.error("Falha ao enviar um aviso:", erro instanceof Error ? erro.name : "erro");
  }
  return "falhou";
}
