import type { Metadata } from "next";
import Link from "next/link";
import { exigirPessoaDeEmpresa } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import { enderecoDoMcp } from "@/assistente/enderecos";
import { NOME_PRODUTO } from "@/config/produto";
import estilos from "./assistente.module.css";

export const metadata: Metadata = { title: "Assistente de IA" };

export default async function PaginaDoAssistente() {
  const { papel } = await exigirPessoaDeEmpresa();
  const exemplo = papel === "rh" ? "Quanto os funcionários economizaram no último mês?" : "Quais promoções de alimentação tem na minha cidade?";
  return (
    <main className={estilos.pagina}>
      <Cabecalho />
      <h1>Assistente de IA</h1>
      <p>Pergunte ao seu assistente sobre o {NOME_PRODUTO}. Ele só consulta: não gera cupom e não altera nada.</p>
      <ol>
        <li>No assistente, adicione um conector personalizado (servidor MCP).</li>
        <li>
          Cole este endereço:
          <code className={estilos.endereco}>{enderecoDoMcp()}</code>
        </li>
        <li>Entre no {NOME_PRODUTO} quando ele pedir e toque em “Autorizar”.</li>
        <li>Pergunte, por exemplo: “{exemplo}”</li>
      </ol>
      <p>
        {papel === "rh"
          ? "Ele lê as promoções e o relatório de meses fechados, sempre com 10 pessoas ou mais por grupo."
          : "Ele lê só as promoções. Seus cupons e seus dados não aparecem para ele."}
      </p>
      <Link href="/clube">Voltar ao início</Link>
    </main>
  );
}
