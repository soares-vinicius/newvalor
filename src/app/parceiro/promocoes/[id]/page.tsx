import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import { listarLojas } from "@/lojas/lojas";
import { buscarDevolvida } from "@/ofertas/ofertas";
import comuns from "../../parceiro.module.css";
import { FormularioDePromocao } from "../formulario";
import estilos from "../promocoes.module.css";

export const metadata: Metadata = { title: "Corrigir promoção" };

export default async function PaginaDeCorrecao({ params }: { params: Promise<{ id: string }> }) {
  const contexto = await exigirPapel("parceiro");
  const { id } = await params;
  const [devolvida, lojas] = await Promise.all([buscarDevolvida(contexto, id), listarLojas(contexto)]);
  if (!devolvida) notFound();
  return (
    <main className={comuns.pagina}>
      <Cabecalho />
      <h1>Corrigir promoção</h1>
      <p>O que nossa equipe pediu:</p>
      <p className={estilos.motivo}>{devolvida.motivo}</p>
      <FormularioDePromocao lojas={lojas} corrigir={{ ofertaId: id, campos: devolvida.campos, lojas: devolvida.lojas }} />
      <p className={estilos.voltar}>
        <Link href="/parceiro/promocoes">Voltar para as promoções</Link>
      </p>
    </main>
  );
}
