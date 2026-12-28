import type { PoolClient } from "pg";
import { formatarMes } from "@/comum/formatar";
import { NOME_PRODUTO } from "@/config/produto";
import { nomeDaCategoria } from "@/ofertas/categorias";
import { celula } from "./celula";
import { lerPainel } from "./painel";

/** Relatório do mês em CSV, no formato que o Excel em português abre direto. Null se o mês não está fechado. */
export async function montarRelatorio(banco: PoolClient, mes: string): Promise<string | null> {
  const painel = await lerPainel(banco, mes);
  if (painel.mes !== mes) return null;
  const { rows } = await banco.query<{ nome: string }>("SELECT nome FROM empresa WHERE id = ctx_empresa()");
  const { adesao, linhas, total } = painel;

  const tabela: (string | number)[][] = [
    [`Relatório ${NOME_PRODUTO}`, formatarMes(mes)],
    ["Empresa", rows[0]?.nome ?? ""],
    ["Pessoas cadastradas", adesao?.elegiveis ?? "menos de 10"],
    ["Contas ativadas", adesao ? (adesao.ativos ?? "não mostrado, para proteger grupos com menos de 10 pessoas") : "menos de 10"],
    [],
    ["Uma pessoa pode aparecer em mais de uma categoria."],
    ["Categoria", "Pessoas", "Cupons usados", "Economia declarada em reais"],
    ...linhas.map(({ categoria, pessoas, cupons, economia }) => [nomeDaCategoria(categoria), pessoas, cupons, reais(economia)]),
    ["Total", "", total.cupons, reais(total.economia)],
    ["Cada linha reúne pelo menos 10 pessoas. As lojas informam os valores, que não são conferidos com a nota. Brinde, frete grátis e outras vantagens sem valor em reais contam como cupom usado, mas não somam na economia."],
  ];
  // A marca no início faz o Excel reconhecer os acentos.
  return `\uFEFF${tabela.map((linha) => linha.map(celula).join(";")).join("\r\n")}\r\n`;
}

function reais(centavos: number): string {
  return `${Math.floor(centavos / 100)},${String(centavos % 100).padStart(2, "0")}`;
}
