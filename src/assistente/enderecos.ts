import { variavel } from "@/config/ambiente";

/** O que um assistente pode pedir. O texto aparece na tela de autorização. */
export const PERMISSOES = [
  { valor: "ofertas:ler", texto: "Procurar as promoções do clube" },
  { valor: "relatorios:ler", texto: "Ler o relatório mensal da empresa, só com números gerais" },
] as const;

export const enderecoDoMcp = (): string => new URL("/mcp", variavel("SITE_URL")).href;

/** Quem emite o acesso. A biblioteca de entrada usa este mesmo endereço. */
export const emissor = (): string => new URL("/api/auth", variavel("SITE_URL")).href;
