import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { obterSessao } from "@/acesso/sessao";
import { NOME_PRODUTO } from "@/config/produto";
import estilos from "./entrar.module.css";
import { FormularioDeEntrada } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

export default async function PaginaDeEntrada() {
  if (await obterSessao(await headers())) redirect("/clube");
  return (
    <main className={estilos.pagina}>
      <Link href="/" className="nome-do-produto">
        {NOME_PRODUTO}
      </Link>
      <FormularioDeEntrada />
    </main>
  );
}
