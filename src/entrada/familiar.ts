import { randomInt } from "node:crypto";
import { after } from "next/server";
import { normalizarCpf, protegerCpf } from "@/colaboradores/cpf";
import { normalizarEmail } from "@/comum/email";
import { semNulo } from "@/comum/texto";
import { variavel } from "@/config/ambiente";
import { emDemonstracao } from "@/config/demonstracao";
import { NOME_PRODUTO } from "@/config/produto";
import { tentarEnviar } from "@/email/enviar";
import { abrirSessao, conexoesDaEntrada, hmac } from "./autenticacao";
import type { DadosDoConvite, ResultadoDoConvite } from "./convite";
import { limparTentativas, reservar } from "./entrar";

type Convite = { id: string; empresa_id: string; empresa: string };

/** Null se o convite venceu, foi cancelado, já foi usado ou se quem convidou perdeu o acesso. */
export async function buscarConviteDeFamiliar(codigo: string): Promise<Convite | null> {
  const { rows } = await conexoesDaEntrada().query<Convite>("SELECT * FROM convite_de_familiar($1)", [semNulo(codigo)]);
  return rows[0] ?? null;
}

/** Junta o que a pessoa digitou: se ela trocar o CPF ou o e-mail depois, o código não vale. */
const provar = (convite: Convite, cpf: Buffer, email: string, codigo: string) =>
  hmac("entrada-de-familiar", [convite.id, cpf.toString("hex"), email, codigo].join(":"));

/** Manda um código para o e-mail da pessoa. A tela responde igual se o CPF ou o e-mail já tem conta. */
export async function pedirComoFamiliar(codigoDoConvite: string, digitado: DadosDoConvite): Promise<ResultadoDoConvite> {
  const convite = emDemonstracao() ? null : await buscarConviteDeFamiliar(codigoDoConvite);
  if (!convite) return "convite_invalido";
  const cpf = normalizarCpf(digitado.cpf);
  if (!cpf) return "cpf_invalido";
  const email = normalizarEmail(digitado.email);
  if (!email) return "email_invalido";
  if (!(await reservar("codigo-pedido", email))) return "bloqueado";
  // Depois da resposta: o tempo também não revela se já há uma conta.
  after(() => enviarCodigo(codigoDoConvite, convite, protegerCpf(cpf, convite.empresa_id), email));
  return "ok";
}

async function enviarCodigo(codigoDoConvite: string, convite: Convite, cpf: Buffer, email: string): Promise<void> {
  try {
    const codigo = String(randomInt(1_000_000)).padStart(6, "0");
    const { rows } = await conexoesDaEntrada().query<{ resposta: "codigo" | "ja_participa" | null }>(
      "SELECT pedir_entrada_de_familiar($1, $2, $3, $4) AS resposta",
      [codigoDoConvite, cpf, email, provar(convite, cpf, email, codigo)],
    );
    const resposta = rows[0]!.resposta;
    if (resposta === "codigo") {
      await tentarEnviar({
        para: email,
        assunto: `Seu código da ${NOME_PRODUTO}: ${codigo}`,
        texto: `Use o código ${codigo} para entrar no clube da ${convite.empresa} como familiar. Ele vale por 10 minutos. Se não foi você, ignore este e-mail e não passe o código a ninguém.`,
      });
    } else if (resposta === "ja_participa") {
      await tentarEnviar({
        para: email,
        assunto: `Não deu para criar sua conta na ${NOME_PRODUTO}`,
        texto: `Alguém usou este e-mail em um convite de familiar da ${NOME_PRODUTO}, mas a conta não pôde ser criada com esses dados. Se você já tem uma conta, entre com o e-mail dela em ${new URL("/entrar", variavel("SITE_URL")).href}. Se não foi você, ignore este e-mail.`,
      });
    }
  } catch (erro) {
    console.error("Falha ao enviar o código do familiar:", erro instanceof Error ? erro.name : "erro");
  }
}

/** Cria o acesso e já entra. Os 5 erros por e-mail são os mesmos da entrada comum. */
export async function entrarComoFamiliar(
  codigoDoConvite: string,
  digitado: DadosDoConvite & { codigo: string },
  cabecalhos: Headers,
): Promise<{ resultado: ResultadoDoConvite; cookies: string[] }> {
  const recusar = (resultado: ResultadoDoConvite) => ({ resultado, cookies: [] });
  const convite = emDemonstracao() ? null : await buscarConviteDeFamiliar(codigoDoConvite);
  if (!convite) return recusar("convite_invalido");
  const cpf = normalizarCpf(digitado.cpf);
  const email = normalizarEmail(digitado.email);
  const codigo = digitado.codigo.replace(/\s/g, "");
  if (!cpf || !email || !/^\d{6}$/.test(codigo)) return recusar("codigo_invalido");
  if (!(await reservar("codigo-errado", email))) return recusar("bloqueado");
  const protegido = protegerCpf(cpf, convite.empresa_id);
  const { rows } = await conexoesDaEntrada().query<{ entrou: boolean }>(
    "SELECT confirmar_entrada_de_familiar($1, $2, $3, $4) AS entrou",
    [codigoDoConvite, protegido, email, provar(convite, protegido, email, codigo)],
  );
  if (!rows[0]!.entrou) return recusar("codigo_invalido");
  await limparTentativas(email);
  return { resultado: "ok", cookies: await abrirSessao(email, cabecalhos) };
}
