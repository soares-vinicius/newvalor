import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { segredo } from "@/config/ambiente";

const chave = () => createHmac("sha256", segredo("ENTRADA_SEGREDO")).update("login-da-empresa").digest();

/** Cifra um texto que só abre para o mesmo uso: o segredo de uma empresa não serve para outra. */
export function fechar(uso: string, texto: string): Buffer {
  const inicio = randomBytes(12);
  const cifra = createCipheriv("aes-256-gcm", chave(), inicio).setAAD(Buffer.from(uso));
  const cifrado = Buffer.concat([cifra.update(texto, "utf8"), cifra.final()]);
  return Buffer.concat([inicio, cifra.getAuthTag(), cifrado]);
}

/** Null se foi mexido, se é de outro uso ou se a chave mudou. */
export function abrir(uso: string, fechado: Buffer): string | null {
  try {
    const cifra = createDecipheriv("aes-256-gcm", chave(), fechado.subarray(0, 12), { authTagLength: 16 })
      .setAAD(Buffer.from(uso))
      .setAuthTag(fechado.subarray(12, 28));
    return Buffer.concat([cifra.update(fechado.subarray(28)), cifra.final()]).toString("utf8");
  } catch {
    return null;
  }
}
