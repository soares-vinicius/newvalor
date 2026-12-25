import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirTermos } from "@/acesso/exigir";
import { obterSessao } from "@/acesso/sessao";
import { Cabecalho } from "@/app/cabecalho";
import { comContexto } from "@/banco/conexao";
import { buscarEmpresa } from "@/empresas/buscar-empresa";
import estilos from "./clube.module.css";

export const metadata: Metadata = { title: "Clube" };

export default async function PaginaDoClube() {
  const contexto = await obterSessao(await headers());
  if (!contexto) redirect("/entrar");
  if (contexto.papel === "admin") redirect("/admin/empresas");
  if (contexto.papel === "parceiro") redirect("/parceiro");
  exigirTermos(contexto);
  const empresa = await comContexto(contexto, (banco) => buscarEmpresa(banco, contexto.empresaId));

  return (
    <main className={estilos.pagina}>
      <Cabecalho />
      <h1>Você entrou pela {empresa?.nome}</h1>
      {contexto.papel === "rh" && (
        <p className={estilos.atalho}>
          <Link href="/rh/colaboradores" className="botao">
            Colaboradores
          </Link>
        </p>
      )}
      {contexto.papel === "colaborador" && (
        <p className={estilos.atalho}>
          <Link href="/termos">Como usamos seus dados</Link>
        </p>
      )}
      <p>As ofertas ainda não estão disponíveis. Esta parte está em construção.</p>
    </main>
  );
}
