import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { obterSessao } from "@/acesso/sessao";
import { sair } from "@/app/entrar/acoes";
import { comContexto } from "@/banco/conexao";
import { NOME_PRODUTO } from "@/config/produto";
import { buscarEmpresa } from "@/empresas/buscar-empresa";
import estilos from "./clube.module.css";

export const metadata: Metadata = { title: "Clube" };

export default async function PaginaDoClube() {
  const contexto = await obterSessao(await headers());
  if (!contexto) redirect("/entrar");
  const empresa = await comContexto(contexto, (banco) => buscarEmpresa(banco, contexto.empresaId));

  return (
    <main className={estilos.pagina}>
      <header>
        <p className="nome-do-produto">{NOME_PRODUTO}</p>
        <form action={sair}>
          <button className={estilos.sair}>Sair</button>
        </form>
      </header>
      <h1>Você entrou pela {empresa?.nome}</h1>
      <p>As ofertas ainda não estão disponíveis. Esta parte está em construção.</p>
    </main>
  );
}
