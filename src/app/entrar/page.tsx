import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { obterSessao } from "@/acesso/sessao";
import { continuarAutorizacao, pedidoDeAutorizacao } from "@/assistente/continuar";
import { emDemonstracao } from "@/config/demonstracao";
import { NOME_PRODUTO } from "@/config/produto";
import { EscolhaDePerfil } from "./demonstracao";
import estilos from "./entrar.module.css";
import { FormularioDeEntrada } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

type Endereco = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PaginaDeEntrada({ searchParams }: Endereco) {
  const autorizacao = pedidoDeAutorizacao(await searchParams);
  if (await obterSessao(await headers())) redirect(continuarAutorizacao(autorizacao) ?? "/clube");
  return (
    <main className={estilos.pagina}>
      <Link href="/" className="nome-do-produto">
        {NOME_PRODUTO}
      </Link>
      {autorizacao && <p>Um assistente de IA pediu acesso. Entre para ver o pedido e decidir.</p>}
      {emDemonstracao() ? <EscolhaDePerfil autorizacao={autorizacao} /> : <FormularioDeEntrada autorizacao={autorizacao} />}
    </main>
  );
}
