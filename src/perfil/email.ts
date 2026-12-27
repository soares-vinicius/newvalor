import { randomInt } from "node:crypto";
import type { Contexto } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarEmail } from "@/comum/email";
import { emDemonstracao } from "@/config/demonstracao";
import { NOME_PRODUTO } from "@/config/produto";
import { tentarEnviar } from "@/email/enviar";
import { conexoesDaEntrada, hmac } from "@/entrada/autenticacao";
import { buscarPerfil } from "./perfil";

export type Pedido = "enviado" | "email_invalido" | "mesmo_email" | "bloqueado" | "nao_enviado" | "demonstracao";
export type Confirmacao = "trocado" | "codigo_invalido" | "email_em_uso";

const novoCodigo = () => String(randomInt(1_000_000)).padStart(6, "0");
const resumo = (contexto: Contexto, email: string, doAtual: string, doNovo: string) =>
  hmac("troca-de-email", [contexto.usuarioId, email, doAtual, doNovo].join(":"));

/**
 * Manda um código para o e-mail atual e outro para o novo. O atual prova que é a pessoa, e o novo, que o endereço
 * existe e é dela. A resposta não diz se o e-mail novo já tem conta.
 */
export async function pedirTroca(contexto: Contexto, digitado: string): Promise<Pedido> {
  // Na demonstração, todas as visitas usam a mesma conta: trocar o e-mail dela tiraria o acesso das outras.
  if (emDemonstracao()) return "demonstracao";
  const novo = normalizarEmail(digitado);
  if (!novo) return "email_invalido";
  const atual = (await buscarPerfil(contexto))?.email;
  if (!atual || novo === atual) return "mesmo_email";
  const { rows } = await conexoesDaEntrada().query<{ pode: boolean }>("SELECT reservar_tentativa($1) AS pode", [
    hmac("pedido-de-troca", contexto.usuarioId),
  ]);
  if (!rows[0]?.pode) return "bloqueado";

  const [doAtual, doNovo] = [novoCodigo(), novoCodigo()];
  await comContexto(contexto, (banco) =>
    banco.query("SELECT pedir_minha_troca($1, $2)", [novo, resumo(contexto, novo, doAtual, doNovo)]),
  );
  const saiu = await Promise.all([
    tentarEnviar({
      para: atual,
      assunto: `Código para trocar seu e-mail do ${NOME_PRODUTO}: ${doAtual}`,
      texto: `Alguém pediu, na sua conta, para trocar o e-mail do ${NOME_PRODUTO}. Se foi você, use o código ${doAtual} no campo do e-mail atual. Ele vale por 10 minutos. Se não foi você, não passe este código a ninguém.`,
    }),
    tentarEnviar({
      para: novo,
      assunto: `Código para confirmar este e-mail no ${NOME_PRODUTO}: ${doNovo}`,
      texto: `Use o código ${doNovo} no campo do e-mail novo. Ele vale por 10 minutos. Se você não pediu, ignore este e-mail.`,
    }),
  ]);
  return saiu.every(Boolean) ? "enviado" : "nao_enviado";
}

/** Ao trocar, todas as sessões caem e a pessoa entra de novo com o e-mail novo. */
export async function confirmarTroca(
  contexto: Contexto,
  { email, doAtual, doNovo }: { email: string; doAtual: string; doNovo: string },
): Promise<Confirmacao> {
  if (emDemonstracao()) return "codigo_invalido";
  const [codigoAtual, codigoNovo] = [doAtual, doNovo].map((codigo) => codigo.replace(/\s/g, ""));
  const novo = normalizarEmail(email);
  if (!novo || !/^\d{6}$/.test(codigoAtual!) || !/^\d{6}$/.test(codigoNovo!)) return "codigo_invalido";
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ resposta: Confirmacao }>("SELECT confirmar_minha_troca($1, $2) AS resposta", [
      novo,
      resumo(contexto, novo, codigoAtual!, codigoNovo!),
    ]),
  );
  return rows[0]!.resposta;
}
