import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { emDemonstracao } from "@/config/demonstracao";
import { listarLojas } from "@/lojas/lojas";
import { buscarParaEditar } from "@/ofertas/ofertas";
import { enviar } from "../acoes";
import { FormularioDePromocao } from "../formulario";
import estilos from "../promocoes.module.css";

export const metadata: Metadata = { title: "Editar promoção" };

export default async function PaginaDeEdicao({ params }: { params: Promise<{ id: string }> }) {
  const contexto = await exigirPapel("parceiro");
  const { id } = await params;
  const [promocao, lojas] = await Promise.all([buscarParaEditar(contexto, id), listarLojas(contexto)]);
  if (!promocao) notFound();
  const { motivo, aprovada, pendente, ...dados } = promocao;
  return (
    <Moldura papel="parceiro" atual="promocoes" estreita>
      <h1>Editar promoção</h1>
      {motivo && (
        <>
          <p>O que nossa equipe pediu:</p>
          <p className={estilos.motivo}>{motivo}</p>
        </>
      )}
      <p>
        {aprovada
          ? "Nossa equipe confere a mudança. Até lá, a promoção continua como está. Cupons já gerados mantêm o desconto prometido."
          : "Nossa equipe confere a promoção antes de ela aparecer para as pessoas."}
        {pendente && " Você já tem uma mudança esperando, e é ela que está abaixo."}
      </p>
      <div className={`cartao ${estilos.quadro}`}>
        <FormularioDePromocao lojas={lojas} comCashback={emDemonstracao()} acao={enviar} editar={{ ofertaId: id, aprovada, ...dados }} />
      </div>
      <p className={estilos.voltar}>
        <Link href="/parceiro/promocoes" className="link">
          Voltar para as promoções
        </Link>
      </p>
    </Moldura>
  );
}
