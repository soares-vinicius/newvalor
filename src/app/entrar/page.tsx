import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { obterSessao } from "@/acesso/sessao";
import { continuarAutorizacao, pedidoDeAutorizacao } from "@/assistente/continuar";
import { Logo } from "@/app/logo";
import { emDemonstracao } from "@/config/demonstracao";
import { EscolhaDePerfil } from "./demonstracao";
import estilos from "./entrar.module.css";
import { FormularioDeEntrada } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

type Endereco = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PaginaDeEntrada({ searchParams }: Endereco) {
  const autorizacao = pedidoDeAutorizacao(await searchParams);
  if (await obterSessao(await headers())) redirect(continuarAutorizacao(autorizacao) ?? "/clube");
  return (
    <div className={estilos.pagina}>
      <header className={estilos.lateral}>
        <Link href="/">
          <Logo />
        </Link>
        <p>Descontos perto do trabalho, oferecidos pela sua empresa.</p>
      </header>
      <main className={estilos.conteudo}>
        {autorizacao && <p>Um assistente de IA pediu acesso. Entre para ver o pedido e decidir.</p>}
        {emDemonstracao() ? <EscolhaDePerfil autorizacao={autorizacao} /> : <FormularioDeEntrada autorizacao={autorizacao} />}
      </main>
    </div>
  );
}
