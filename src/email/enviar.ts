import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { variavel } from "@/config/ambiente";

export type Mensagem = { para: string; assunto: string; texto: string };

/** Ainda não há serviço de e-mail contratado: grava a mensagem em uma pasta local. */
export async function enviarEmail(mensagem: Mensagem): Promise<void> {
  const pasta = variavel("EMAIL_PASTA_LOCAL");
  await mkdir(pasta, { recursive: true });
  await appendFile(path.join(pasta, "caixa.jsonl"), JSON.stringify(mensagem) + "\n", { mode: 0o600 });
}
