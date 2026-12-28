import { NOME_PRODUTO } from "./produto";

/** Site público só com dados fictícios, em que a pessoa escolhe um perfil em vez de receber um código. */
export const emDemonstracao = (): boolean => process.env.DEMONSTRACAO === "1";

/** As contas principais. Elas vêm de banco/exemplo.sql. */
export const PERFIS = [
  { id: "funcionario", nome: "Funcionário", email: "ana@aurora.example", texto: "Busca promoções da empresa em que trabalha." },
  { id: "rh", nome: "Empresa (RH)", email: "rh@aurora.example", texto: "Cadastra e desliga funcionários e vê as promoções." },
  { id: "parceiro", nome: "Parceiro", email: "parceiro@cantina.example", texto: "Cria promoções e cuida das lojas da marca." },
  { id: "equipe", nome: `Equipe ${NOME_PRODUTO}`, email: "admin@vantae.example", texto: "Aprova promoções e edita empresas, marcas e lojas." },
] as const;

/** Contas para testar situações específicas. Elas vêm de banco/exemplo-demonstracao.sql. */
export const OUTRAS_CONTAS = [
  {
    tipo: "Funcionários",
    contas: [
      { id: "funcionario-bruno", nome: "Bruno, já usa o clube", email: "bruno@aurora.example", texto: "Tem cupons, favoritos, avisos e economia." },
      { id: "funcionario-carla", nome: "Carla, primeiro acesso", email: "carla@aurora.example", texto: "Ainda precisa aceitar os termos." },
      { id: "funcionario-fabio", nome: "Fábio, de outra empresa", email: "fabio@boreal.example", texto: "Trabalha na Empresa Boreal." },
      { id: "familiar-davi", nome: "Davi, familiar do Bruno", email: "davi@familia.example", texto: "Usa o clube pelo convite do Bruno, sem o RH saber." },
    ],
  },
  {
    tipo: "Empresas (RH)",
    contas: [
      { id: "rh-cedro", nome: "Empresa Cedro, 60 pessoas", email: "rh@cedro.example", texto: "Lista com duas páginas e todas as situações." },
      { id: "rh-boreal", nome: "Empresa Boreal, 2 pessoas", email: "rh@boreal.example", texto: "Pequena demais para ver números no painel." },
    ],
  },
  {
    tipo: "Parceiros",
    contas: [
      { id: "parceiro-mercado", nome: "Mercado Exemplo", email: "parceiro@mercado.example", texto: "Seis lojas, com promoção futura, vencida e esgotada." },
      { id: "parceiro-moda", nome: "Moda Exemplo", email: "parceiro@moda.example", texto: "Código próprio, promoção pausada, devolvida e encerrada." },
      { id: "parceiro-novo", nome: "Marca Nova Exemplo", email: "parceiro@nova.example", texto: "Sem lojas nem promoções, para começar do zero." },
    ],
  },
] as const;

/** Únicas contas que entram sem código. */
export const CONTAS = [...PERFIS, ...OUTRAS_CONTAS.flatMap(({ contas }) => [...contas])];
