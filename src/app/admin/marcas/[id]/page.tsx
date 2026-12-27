import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { formatarCnpj } from "@/empresas/cnpj";
import { listarLojasDaMarca } from "@/lojas/equipe";
import { buscarParaEditar } from "@/marcas/marcas";
import estilos from "../../admin.module.css";
import { FormularioDeEdicao } from "../formulario";

export const metadata: Metadata = { title: "Editar marca" };

export default async function PaginaDeEdicaoDaMarca({ params }: { params: Promise<{ id: string }> }) {
  const contexto = await exigirPapel("admin");
  const { id } = await params;
  const [marca, lojas] = await Promise.all([buscarParaEditar(contexto, id), listarLojasDaMarca(contexto, id)]);
  if (!marca) notFound();
  return (
    <Moldura papel="admin" atual="marcas" estreita>
      <div className="cartao">
        <h1>Editar marca</h1>
        <FormularioDeEdicao marcaId={id} dados={{ ...marca, cnpj: formatarCnpj(marca.cnpj) }} />
      </div>
      <section className={estilos.secao}>
        <h2 className="titulo-da-secao">Lojas</h2>
        {lojas.length === 0 && <p>O Parceiro ainda não cadastrou lojas.</p>}
        <ul className="cartoes">
          {lojas.map((loja) => (
            <li key={loja.id} className="cartao">
              <h3>{loja.nome}</h3>
              <p>{loja.cidade}</p>
              <Link
                href={`/admin/marcas/${id}/lojas/${loja.id}`}
                className={`link ${estilos.editar}`}
                aria-label={`Editar loja: ${loja.nome}`}
              >
                Editar loja
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <p className={estilos.voltar}>
        <Link href="/admin/marcas" className="link">
          Voltar para as marcas
        </Link>
      </p>
    </Moldura>
  );
}
