import { createHmac } from "node:crypto";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { after } from "next/server";
import pg from "pg";
import { autorizacaoDoAssistente } from "@/assistente/autorizacao";
import { segredo, variavel } from "@/config/ambiente";
import { NOME_PRODUTO } from "@/config/produto";
import { enviarEmail } from "@/email/enviar";
import { buscarContexto } from "./contexto";

const MINUTOS_DO_CODIGO = 10;

/** HMAC com rótulo, para que o mesmo texto gere chaves diferentes em cada uso. */
export function hmac(uso: string, texto: string): Buffer {
  return createHmac("sha256", segredo("ENTRADA_SEGREDO")).update(`${uso}:${texto}`).digest();
}

function criar(conexoes: pg.Pool) {
  return betterAuth({
    appName: NOME_PRODUTO,
    baseURL: variavel("SITE_URL"),
    secret: segredo("ENTRADA_SEGREDO"),
    database: conexoes,
    telemetry: { enabled: false },
    advanced: {
      // A checagem exigiria colunas de senha e foto, que não coletamos. testes/banco/entrada.test.ts cobre o uso real.
      database: { generateId: "uuid", validateSchema: false },
      ipAddress: { disableIpTracking: true },
    },
    user: {
      modelName: "usuario",
      fields: { name: "nome", emailVerified: "email_verificado", createdAt: "criado_em", updatedAt: "atualizado_em" },
    },
    session: {
      modelName: "sessao",
      fields: {
        userId: "usuario_id",
        expiresAt: "expira_em",
        ipAddress: "ip",
        userAgent: "navegador",
        createdAt: "criado_em",
        updatedAt: "atualizado_em",
      },
    },
    account: { modelName: "conta", fields: { userId: "usuario_id" } },
    verification: {
      modelName: "verificacao",
      storeIdentifier: "hashed",
      fields: {
        identifier: "identificador",
        value: "valor",
        expiresAt: "expira_em",
        createdAt: "criado_em",
        updatedAt: "atualizado_em",
      },
    },
    databaseHooks: {
      session: { create: { before: async (sessao) => ({ data: { ...sessao, ipAddress: null, userAgent: null } }) } },
    },
    plugins: [
      emailOTP({
        disableSignUp: true,
        expiresIn: MINUTOS_DO_CODIGO * 60,
        allowedAttempts: 5,
        storeOTP: { hash: async (codigo) => hmac("codigo", codigo).toString("hex") },
        // Envia depois da resposta: o tempo não revela se o e-mail existe.
        async sendVerificationOTP({ email, otp }) {
          after(() => enviarCodigo(email, otp));
        },
      }),
      ...autorizacaoDoAssistente(),
      nextCookies(), // precisa ser o último
    ],
  });
}

async function enviarCodigo(email: string, codigo: string): Promise<void> {
  try {
    const { rows } = await conexoesDaEntrada().query<{ id: string }>("SELECT id FROM usuario WHERE email = $1", [email]);
    // Quem foi desligado não recebe código, e a tela responde igual.
    if (!rows[0] || !(await buscarContexto(conexoesDaEntrada(), rows[0].id))) return;
    await enviarEmail({
      para: email,
      assunto: `Seu código da ${NOME_PRODUTO}: ${codigo}`,
      texto: `Use o código ${codigo} para entrar. Ele vale por ${MINUTOS_DO_CODIGO} minutos e só uma vez. Se não foi você, ignore este e-mail.`,
    });
  } catch (erro) {
    console.error("Falha ao enviar o código de entrada:", erro instanceof Error ? erro.name : "erro");
  }
}

/** Abre a sessão de quem já provou quem é por outro caminho. Devolve os cookies. */
export async function abrirSessao(email: string, cabecalhos: Headers): Promise<string[]> {
  const { api } = obterAutenticacao();
  const otp = await api.createVerificationOTP({ body: { email, type: "sign-in" } });
  const { headers } = await api.signInEmailOTP({ body: { email, otp }, headers: cabecalhos, returnHeaders: true });
  return headers.getSetCookie();
}

let conexoes: pg.Pool | undefined;
let autenticacao: ReturnType<typeof criar> | undefined;

export function conexoesDaEntrada(): pg.Pool {
  if (!conexoes) {
    conexoes = new pg.Pool({ connectionString: variavel("BANCO_URL_ENTRADA"), max: 5 });
    conexoes.on("error", (erro) => console.error("Conexão ociosa com o banco caiu:", erro.message));
  }
  return conexoes;
}

export function obterAutenticacao() {
  return (autenticacao ??= criar(conexoesDaEntrada()));
}

export async function encerrarEntrada(): Promise<void> {
  await conexoes?.end();
  conexoes = autenticacao = undefined;
}
