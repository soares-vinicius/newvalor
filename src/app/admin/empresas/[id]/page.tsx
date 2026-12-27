import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { formatarCnpj } from "@/empresas/cnpj";
import { buscarParaEditar } from "@/empresas/editar-empresa";
import estilos from "../../admin.module.css";
import { FormularioDeEdicao } from "../formulario";

export const metadata: Metadata = { title: "Editar empresa" };

export default async function PaginaDeEdicaoDaEmpresa({ params }: { params: Promise<{ id: string }> }) {
  const contexto = await exigirPapel("admin");
  const { id } = await params;
  const empresa = await buscarParaEditar(contexto, id);
  if (!empresa) notFound();
  return (
    <Moldura papel="admin" atual="empresas" estreita>
      <div className="cartao">
        <h1>Editar empresa</h1>
        <FormularioDeEdicao empresaId={id} dados={{ ...empresa, cnpj: formatarCnpj(empresa.cnpj) }} />
      </div>
      <p className={estilos.voltar}>
        <Link href="/admin/empresas" className="link">
          Voltar para as empresas
        </Link>
      </p>
    </Moldura>
  );
}
