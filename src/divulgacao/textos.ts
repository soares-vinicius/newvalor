import { entradaPorSenha } from "@/config/entrada";
import { NOME_PRODUTO } from "@/config/produto";
import type { Divulgacao } from "./divulgacao";

type Dados = Pick<Divulgacao, "empresa" | "endereco" | "conviteLigado">;

/** Os três passos, iguais no cartaz e na mensagem. */
export const passos = ({ conviteLigado }: Pick<Dados, "conviteLigado">): string[] => [
  conviteLigado
    ? entradaPorSenha()
      ? "Confirme seu CPF ou sua matrícula e crie uma senha."
      : "Entre com seu CPF e um e-mail seu."
     : "Entre com o e-mail que a empresa cadastrou.",
  "Escolha uma promoção e gere o cupom.",
  "Mostre o cupom na loja.",
];

/** Só promete o que os termos dizem; ver src/termos/texto.ts. */
export const PROMESSA = "O RH não vê onde você compra nem quais cupons você usa.";

/** Pronta para colar no WhatsApp: o asterisco vira negrito lá. */
export const mensagemDoWhatsApp = (dados: Dados): string =>
  [
    `Oi, pessoal! A ${dados.empresa} oferece a *${NOME_PRODUTO}*, um clube de descontos para a equipe.`,
    passos(dados)
      .map((passo, i) => `${i + 1}. ${passo}`)
      .join("\n"),
    `Comece aqui: ${dados.endereco}`,
    PROMESSA,
  ].join("\n\n");
