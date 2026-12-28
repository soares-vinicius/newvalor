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
import { limparTentativas, reservar } from "./entrar";

export type DadosDoConvite = { cpf: string; email: string };
export type ResultadoDoConvite = "ok" | "cpf_invalido" | "email_invalido" | "codigo_invalido" | "bloqueado" | "convite_invalido";

type Convite = { id: string; nome: string };

/** A empresa do convite, ou null se ele foi desligado, trocado ou nunca existiu. */
export async function buscarConvite(codigo: string): Promise<Convite | null> {
  const { rows } = await conexoesDaEntrada().query<Convite>("SELECT * FROM empresa_do_convite($1)", [semNulo(codigo)]);
  return rows[0] ?? null;
}

const resumo = (empresaId: string, email: string, codigo: string) =>
  hmac("entrada-por-convite", [empresaId, email, codigo].join(":"));

/**
 * Manda um código para o e-mail da pessoa se o RH a cadastrou, sem e-mail, com este CPF.
 * A resposta é a mesma quando o CPF não está na lista: senão, qualquer um saberia quem trabalha na empresa.
 */
export async function pedirPeloConvite(convite: string, digitado: DadosDoConvite): Promise<ResultadoDoConvite> {
  // Na demonstração ninguém deve digitar CPF nem e-mail; a tela oferece uma conta fictícia.
  const empresa = emDemonstracao() ? null : await buscarConvite(convite);
  if (!empresa) return "convite_invalido";
  const cpf = normalizarCpf(digitado.cpf);
  if (!cpf) return "cpf_invalido";
  const email = normalizarEmail(digitado.email);
  if (!email) return "email_invalido";
  if (!(await reservar("codigo-pedido", email))) return "bloqueado";
  // Depois da resposta: o tempo também não revela se o CPF está na lista.
  after(() => enviarCodigo(convite, empresa, protegerCpf(cpf, empresa.id), email));
  return "ok";
}

async function enviarCodigo(convite: string, empresa: Convite, cpf: Buffer, email: string): Promise<void> {
  try {
    const codigo = String(randomInt(1_000_000)).padStart(6, "0");
    const { rows } = await conexoesDaEntrada().query<{ resposta: "codigo" | "ja_tem_conta" | null }>(
      "SELECT pedir_entrada_por_convite($1, $2, $3, $4) AS resposta",
      [convite, cpf, email, resumo(empresa.id, email, codigo)],
    );
    const resposta = rows[0]!.resposta;
    if (resposta === "codigo") {
      await tentarEnviar({
        para: email,
        assunto: `Seu código do ${NOME_PRODUTO}: ${codigo}`,
        texto: `Use o código ${codigo} para entrar no clube da ${empresa.nome}. Ele vale por 10 minutos. Se não foi você, ignore este e-mail e não passe o código a ninguém.`,
      });
    } else if (resposta === "ja_tem_conta") {
      await tentarEnviar({
        para: email,
        assunto: `Este e-mail já tem uma conta no ${NOME_PRODUTO}`,
        texto: `Alguém usou este e-mail no convite da ${empresa.nome}, mas ele já tem uma conta. Se foi você, volte ao convite e use outro e-mail. Para entrar na conta que já existe, acesse ${new URL("/entrar", variavel("SITE_URL")).href}.`,
      });
    }
  } catch (erro) {
    console.error("Falha ao enviar o código do convite:", erro instanceof Error ? erro.name : "erro");
  }
}

/** Cria o acesso e já entra. Os 5 erros por e-mail são os mesmos da entrada comum. */
export async function entrarPeloConvite(
  convite: string,
  digitado: DadosDoConvite & { codigo: string },
  cabecalhos: Headers,
): Promise<{ resultado: ResultadoDoConvite; cookies: string[] }> {
  const recusar = (resultado: ResultadoDoConvite) => ({ resultado, cookies: [] });
  const empresa = emDemonstracao() ? null : await buscarConvite(convite);
  if (!empresa) return recusar("convite_invalido");
  const cpf = normalizarCpf(digitado.cpf);
  const email = normalizarEmail(digitado.email);
  const codigo = digitado.codigo.replace(/\s/g, "");
  if (!cpf || !email || !/^\d{6}$/.test(codigo)) return recusar("codigo_invalido");
  if (!(await reservar("codigo-errado", email))) return recusar("bloqueado");
  const { rows } = await conexoesDaEntrada().query<{ entrou: boolean }>(
    "SELECT confirmar_entrada_por_convite($1, $2, $3, $4) AS entrou",
    [convite, protegerCpf(cpf, empresa.id), email, resumo(empresa.id, email, codigo)],
  );
  if (!rows[0]!.entrou) return recusar("codigo_invalido");
  await limparTentativas(email);
  return { resultado: "ok", cookies: await abrirSessao(email, cabecalhos) };
}
