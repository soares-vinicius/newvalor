import { randomUUID } from "node:crypto";
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { variavel } from "@/config/ambiente";
import { emDemonstracao } from "@/config/demonstracao";
import { NOME_PRODUTO } from "@/config/produto";

export type Mensagem = { para: string; assunto: string; texto: string };

const ESPERAS = [500, 2000]; // entre as três tentativas, em milissegundos
const LIMITE_DA_TENTATIVA = 10_000;
const PASSAGEIROS = ["rate_limit_exceeded", "concurrent_idempotent_requests"];

/** O nome vai para o registro: só a situação e o código do serviço, porque o texto dele pode citar o endereço. */
class ErroDeEnvio extends Error {
  constructor(motivo: string, readonly passageiro: boolean) {
    super("O serviço de e-mail não aceitou a mensagem.");
    this.name = `ErroDeEnvio (${motivo})`;
  }
}

/** Com RESEND_CHAVE, envia de verdade. Sem ela, grava a mensagem em uma pasta local. */
export async function enviarEmail(mensagem: Mensagem): Promise<void> {
  // O site da demonstração é aberto: qualquer visita poderia mandar mensagens nossas para qualquer endereço.
  if (emDemonstracao()) throw new ErroDeEnvio("demonstração", false);
  if (process.env.RESEND_CHAVE) return enviarPeloServico(mensagem);
  const pasta = variavel("EMAIL_PASTA_LOCAL");
  await mkdir(pasta, { recursive: true });
  await appendFile(path.join(pasta, "caixa.jsonl"), JSON.stringify(mensagem) + "\n", { mode: 0o600 });
}

async function enviarPeloServico({ para, assunto, texto }: Mensagem): Promise<void> {
  const pedido = {
    method: "POST",
    headers: {
      Authorization: `Bearer ${variavel("RESEND_CHAVE")}`,
      "Content-Type": "application/json",
      // A mesma em todas as tentativas: se a resposta se perder, a pessoa não recebe a mensagem duas vezes.
      "Idempotency-Key": randomUUID(),
    },
    body: JSON.stringify({
      from: `${NOME_PRODUTO} <${variavel("EMAIL_REMETENTE")}>`,
      to: [para],
      subject: assunto,
      text: texto,
    }),
  };
  for (let tentativa = 0; ; tentativa++) {
    const erro = await pedirEnvio(pedido);
    if (!erro) return;
    const espera = ESPERAS[tentativa];
    if (!erro.passageiro || espera === undefined) throw erro;
    await new Promise((seguir) => setTimeout(seguir, espera));
  }
}

async function pedirEnvio(pedido: RequestInit): Promise<ErroDeEnvio | null> {
  let resposta: Response;
  try {
    resposta = await fetch("https://api.resend.com/emails", { ...pedido, signal: AbortSignal.timeout(LIMITE_DA_TENTATIVA) });
  } catch {
    return new ErroDeEnvio("sem resposta", true);
  }
  if (resposta.ok) return null;
  const corpo: unknown = await resposta.json().catch(() => null);
  const nome = corpo && typeof corpo === "object" && "name" in corpo ? String(corpo.name) : "";
  const codigo = /^[a-z_]{1,60}$/.test(nome) ? nome : "sem código";
  return new ErroDeEnvio(`${resposta.status} ${codigo}`, resposta.status >= 500 || PASSAGEIROS.includes(codigo));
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
