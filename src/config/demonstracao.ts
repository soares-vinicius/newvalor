import { NOME_PRODUTO } from "./produto";

/** Site público só com dados fictícios, em que a pessoa escolhe um perfil em vez de receber um código. */
export const emDemonstracao = (): boolean => process.env.DEMONSTRACAO === "1";

/** Únicas contas que entram sem código. Elas vêm de banco/exemplo.sql. */
export const PERFIS = [
  { id: "funcionario", nome: "Funcionário", email: "ana@aurora.example", texto: "Busca promoções da empresa em que trabalha." },
  { id: "rh", nome: "Empresa (RH)", email: "rh@aurora.example", texto: "Cadastra e desliga funcionários e vê as promoções." },
  { id: "parceiro", nome: "Parceiro", email: "parceiro@cantina.example", texto: "Cria promoções e cuida das lojas da marca." },
  { id: "equipe", nome: `Equipe ${NOME_PRODUTO}`, email: "admin@vantae.example", texto: "Aprova promoções e edita empresas, marcas e lojas." },
] as const;
