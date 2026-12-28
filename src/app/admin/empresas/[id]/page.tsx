import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { formatarCnpj } from "@/empresas/cnpj";
import { buscarParaEditar } from "@/empresas/editar-empresa";
import { buscarLogin } from "@/login-da-empresa/configurar";
import { enderecoDeRetorno } from "@/login-da-empresa/entrar";
import estilos from "../../admin.module.css";
import { FormularioDeEdicao } from "../formulario";
import { FormularioDoLogin } from "./login";

export const metadata: Metadata = { title: "Editar empresa" };

export default async function PaginaDeEdicaoDaEmpresa({ params }: { params: Promise<{ id: string }> }) {
  const contexto = await exigirPapel("admin");
  const { id } = await params;
  const empresa = await buscarParaEditar(contexto, id);
  if (!empresa) notFound();
  const login = await buscarLogin(contexto, id);
  return (
    <Moldura papel="admin" atual="empresas" estreita>
      <div className="cartao">
        <h1>Editar empresa</h1>
        <FormularioDeEdicao empresaId={id} dados={{ ...empresa, cnpj: formatarCnpj(empresa.cnpj) }} />
      </div>
      <section aria-labelledby="login" className={`cartao ${estilos.secao}`}>
        <h2 id="login">Login da empresa</h2>
        <p>
          {login ? "Ligado. " : "Desligado. "}
          Com ele, as pessoas entram com a conta de trabalho, como a da Microsoft ou a do Google, em vez de um código.
        </p>
        <FormularioDoLogin empresaId={id} nome={empresa.nome} atual={login} retorno={enderecoDeRetorno()} />
      </section>
      <p className={estilos.voltar}>
        <Link href="/admin/empresas" className="link">
          Voltar para as empresas
        </Link>
      </p>
    </Moldura>
  );
}
