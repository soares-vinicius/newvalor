import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import estilos from "../colaboradores.module.css";
import { FormularioDePessoa } from "./formulario";

export const metadata: Metadata = { title: "Cadastrar uma pessoa" };

export default async function PaginaDeNovaPessoa() {
  await exigirPapel("rh");
  return (
    <main className={estilos.pagina}>
      <Cabecalho />
      <h1>Cadastrar uma pessoa</h1>
      <p>O CPF serve só para não cadastrar a mesma pessoa duas vezes. O número não fica guardado.</p>
      <FormularioDePessoa />
      <Link href="/rh/colaboradores">Ver colaboradores</Link>
    </main>
  );
}
