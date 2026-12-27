import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { segredo } from "@/config/ambiente";

const chave = () => createHmac("sha256", segredo("CPF_SEGREDO")).update("cifra-do-perfil").digest();

/** Início aleatório (12), conferência (16) e o CPF cifrado (11). Só abre para a mesma pessoa. */
export function cifrarCpf(cpf: string, usuarioId: string): Buffer {
  const inicio = randomBytes(12);
  const cifra = createCipheriv("aes-256-gcm", chave(), inicio).setAAD(Buffer.from(usuarioId));
  const texto = Buffer.concat([cifra.update(cpf, "utf8"), cifra.final()]);
  return Buffer.concat([inicio, cifra.getAuthTag(), texto]);
}

/** Null se a chave mudou ou se o valor é de outra pessoa. */
export function decifrarCpf(cifrado: Buffer, usuarioId: string): string | null {
  try {
    const cifra = createDecipheriv("aes-256-gcm", chave(), cifrado.subarray(0, 12), { authTagLength: 16 })
      .setAAD(Buffer.from(usuarioId))
      .setAuthTag(cifrado.subarray(12, 28));
    return Buffer.concat([cifra.update(cifrado.subarray(28)), cifra.final()]).toString("utf8");
  } catch {
    return null;
  }
}
