import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { listarColaboradores } from "@/colaboradores/listar";
import { formatarCnpj } from "@/empresas/cnpj";
import { buscarMinhaEmpresa } from "@/empresas/minha-empresa";
import estilos from "./colaboradores.module.css";
import { ListaDePessoas } from "./lista";

export const metadata: Metadata = { title: "Colaboradores" };

export default async function PaginaDeColaboradores() {
  const contexto = await exigirPapel("rh");
  const [lista, empresa] = await Promise.all([listarColaboradores(contexto), buscarMinhaEmpresa(contexto)]);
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
        <Link href="/rh/divulgar" className="botao botao-secundario">
          Divulgar o clube
        </Link>
      </div>
      <p className={estilos.empresa}>
        {empresa.nome}, CNPJ {formatarCnpj(empresa.cnpj)}.{" "}
        <Link href="/rh/empresa" className="link">
          Dados da empresa
        </Link>
      </p>
      <ListaDePessoas inicial={lista} />
    </Moldura>
  );
}
