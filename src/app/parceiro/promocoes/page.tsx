import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { ResumoDaPromocao } from "@/app/resumo-da-promocao";
import { listarOfertas, type OfertaNaLista } from "@/ofertas/ofertas";
import { BotaoDePausa } from "./pausa";
import estilos from "./promocoes.module.css";

export const metadata: Metadata = { title: "Promoções" };

const SITUACOES: Record<OfertaNaLista["situacao"], string> = {
  em_analise: "Em análise pela nossa equipe",
  devolvida: "Devolvida para correção",
  publicada: "No ar",
  pausada: "Pausada",
  encerrada: "Encerrada",
};

export default async function PaginaDePromocoes() {
  const ofertas = await listarOfertas(await exigirPapel("parceiro"));
  return (
    <Moldura papel="parceiro" atual="promocoes">
      <div className={estilos.topo}>
        <h1>Suas promoções</h1>
          <Link href="/parceiro/promocoes/nova" className="botao">
            Criar promoção
          </Link>
      </div>
      {ofertas.length === 0 && <p>Nenhuma promoção ainda.</p>}
      <ul className={`cartoes ${estilos.lista}`}>
        {ofertas.map((oferta) => (
          <li key={oferta.id} className="cartao">
            <h2>{oferta.titulo}</h2>
            <p>
              <span className={oferta.situacao === "publicada" && !oferta.vencida ? "etiqueta etiqueta-ativa" : "etiqueta"}>
                {oferta.vencida && oferta.situacao !== "devolvida" ? "Vencida" : SITUACOES[oferta.situacao]}
              </span>
            </p>
            {oferta.situacao === "devolvida" && (
              <>
                <p className={estilos.motivo}>{oferta.motivo}</p>
                <p>
                  <Link
                    href={`/parceiro/promocoes/${oferta.id}`}
                    className="link"
                    aria-label={`Corrigir e reenviar: ${oferta.titulo}`}
                  >
                    Corrigir e reenviar
                  </Link>
                </p>
              </>
            )}
            <ResumoDaPromocao oferta={oferta} />
            {!oferta.vencida && (oferta.situacao === "publicada" || oferta.situacao === "pausada") && (
              <BotaoDePausa ofertaId={oferta.id} titulo={oferta.titulo} pausada={oferta.situacao === "pausada"} />
            )}
          </li>
        ))}
      </ul>
    </Moldura>
  );
}
