import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { ResumoDaPromocao } from "@/app/resumo-da-promocao";
import { formatarData } from "@/comum/formatar";
import { listarTodas, type OfertaDaEquipe } from "@/ofertas/equipe";
import estilos from "../../admin.module.css";
import { ControlesDaPromocao } from "./controles";

export const metadata: Metadata = { title: "Todas as promoções" };

const SITUACOES: Record<OfertaDaEquipe["situacao"], string> = {
  em_analise: "Esperando aprovação",
  devolvida: "Devolvida ao Parceiro",
  publicada: "No ar",
  pausada: "Pausada",
  encerrada: "Encerrada",
};

function situacaoNaTela({ situacao, vencida, marcaAtiva, suspensa }: OfertaDaEquipe): string {
  if (situacao === "publicada" && vencida) return "Vencida";
  if (situacao === "publicada" && !marcaAtiva) return "Oculta: marca inativa";
  if (suspensa && !vencida && situacao !== "encerrada") return "Fora do ar: cupons recusados";
  return SITUACOES[situacao];
}

export default async function PaginaDeTodasAsPromocoes() {
  const ofertas = await listarTodas(await exigirPapel("admin"));
  return (
    <Moldura papel="admin" atual="promocoes">
      <h1>Todas as promoções</h1>
      <p className={estilos.voltar}>
        <Link href="/admin/promocoes" className="link">
          Ver só as que esperam aprovação
        </Link>
      </p>
      {ofertas.length === 0 && <p>Nenhuma promoção ainda.</p>}
      <ul className="cartoes">
        {ofertas.map((oferta) => {
          const situacao = situacaoNaTela(oferta);
          return (
            <li key={oferta.id} className="cartao">
              <h2>{oferta.titulo}</h2>
              <p>{oferta.marca}</p>
              <p>
                <span className={situacao === "No ar" ? "etiqueta etiqueta-ativa" : "etiqueta"}>{situacao}</span>
              </p>
              {oferta.conferidaEm && <p>Conferida em {formatarData(oferta.conferidaEm)}</p>}
              <ResumoDaPromocao oferta={oferta} />
              {oferta.situacao !== "encerrada" && (
                <Link href={`/admin/promocoes/${oferta.id}`} className={`link ${estilos.editar}`} aria-label={`Editar: ${oferta.titulo}`}>
                  Editar
                </Link>
              )}
              <ControlesDaPromocao
                ofertaId={oferta.id}
                titulo={oferta.titulo}
                situacao={oferta.situacao}
                vencida={oferta.vencida}
              />
            </li>
          );
        })}
      </ul>
    </Moldura>
  );
}
