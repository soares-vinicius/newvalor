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

/** Para convites e avisos: devolve false se não saiu, sem registrar o endereço, e a tela oferece reenviar. */
export async function tentarEnviar(mensagem: Mensagem): Promise<boolean> {
  try {
    await enviarEmail(mensagem);
    return true;
  } catch (erro) {
    console.error("Falha ao enviar a mensagem:", erro instanceof Error ? erro.name : "erro");
    return false;
  }
}
