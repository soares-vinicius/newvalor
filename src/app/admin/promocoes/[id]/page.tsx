import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { FormularioDePromocao } from "@/app/parceiro/promocoes/formulario";
import { emDemonstracao } from "@/config/demonstracao";
import { listarLojasDaOferta } from "@/lojas/equipe";
import { buscarParaEditar, buscarVersao } from "@/ofertas/ofertas";
import estilos from "../../admin.module.css";
import { salvar } from "./acoes";

export const metadata: Metadata = { title: "Editar promoção" };

export default async function PaginaDeEdicaoDaPromocao({ params }: { params: Promise<{ id: string }> }) {
  const contexto = await exigirPapel("admin");
  const { id } = await params;
  // A versão vem primeiro: se algo mudar entre as duas leituras, salvar recusa em vez de apagar a mudança.
  const versao = await buscarVersao(contexto, id);
  const [promocao, lojas] = await Promise.all([buscarParaEditar(contexto, id), listarLojasDaOferta(contexto, id)]);
  if (!versao || !promocao) notFound();
  const { motivo, aprovada, pendente, ...dados } = promocao;
  return (
    <Moldura papel="admin" atual="promocoes" estreita>
      <h1>Editar promoção</h1>
      <p>
        {aprovada
          ? "A mudança vale assim que você salvar. Cupons já gerados mantêm o desconto prometido."
          : "A promoção continua na fila: depois de salvar, ainda é preciso aprovar."}
      </p>
      {pendente && <p>O Parceiro pediu uma mudança, e é ela que está abaixo. Ao salvar, ela passa a valer com os seus ajustes.</p>}
      {motivo && <p>O que a equipe tinha pedido ao Parceiro: {motivo}</p>}
      <div className={`cartao ${estilos.secao}`}>
        <FormularioDePromocao
          comCashback={emDemonstracao()}
          lojas={lojas}
          acao={salvar.bind(null, versao)}
          editar={{ ofertaId: id, aprovada, ...dados }}
          botao="Salvar"
        />
      </div>
      <p className={estilos.voltar}>
        <Link href="/admin/promocoes/todas" className="link">
          Voltar para as promoções
        </Link>
      </p>
    </Moldura>
  );
}
