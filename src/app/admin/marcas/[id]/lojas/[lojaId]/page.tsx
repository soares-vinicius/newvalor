import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { listarLojasDaMarca } from "@/lojas/equipe";
import estilos from "../../../../admin.module.css";
import { FormularioDeLoja } from "../../../formulario";

export const metadata: Metadata = { title: "Editar loja" };

export default async function PaginaDeEdicaoDaLoja({ params }: { params: Promise<{ id: string; lojaId: string }> }) {
  const contexto = await exigirPapel("admin");
  const { id, lojaId } = await params;
  const loja = (await listarLojasDaMarca(contexto, id)).find((uma) => uma.id === lojaId);
  if (!loja) notFound();
  return (
    <Moldura papel="admin" atual="marcas" estreita>
      <div className="cartao">
        <h1>Editar loja</h1>
        <FormularioDeLoja marcaId={id} lojaId={lojaId} dados={{ nome: loja.nome, cidade: loja.cidade }} />
      </div>
      <p className={estilos.voltar}>
        <Link href={`/admin/marcas/${id}`} className="link">
          Voltar para a marca
        </Link>
      </p>
    </Moldura>
  );
}
