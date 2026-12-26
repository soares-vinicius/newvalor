import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { listarColaboradores } from "@/colaboradores/listar";
import estilos from "./colaboradores.module.css";
import { ListaDePessoas } from "./lista";

export const metadata: Metadata = { title: "Colaboradores" };

export default async function PaginaDeColaboradores() {
  const lista = await listarColaboradores(await exigirPapel("rh"));
  return (
    <Moldura papel="rh" atual="colaboradores">
      <div className={estilos.topo}>
        <h1>Colaboradores</h1>
        <Link href="/rh/colaboradores/novo" className="botao">
          Cadastrar uma pessoa
        </Link>
        <Link href="/rh/colaboradores/importar" className="botao botao-secundario">
          Importar colaboradores
        </Link>
      </div>
      <ListaDePessoas inicial={lista} />
    </Moldura>
  );
}
