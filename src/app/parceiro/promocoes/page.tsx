import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import { NavegacaoDoParceiro } from "@/app/navegacao";
import { ResumoDaPromocao } from "@/app/resumo-da-promocao";
import { listarOfertas, type OfertaNaLista } from "@/ofertas/ofertas";
import comuns from "../parceiro.module.css";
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
    <main className={comuns.pagina}>
      <Cabecalho />
      <NavegacaoDoParceiro atual="promocoes" />
      <h1>Suas promoções</h1>
      <p>
        <Link href="/parceiro/promocoes/nova" className="botao">
          Criar promoção
        </Link>
      </p>
      {ofertas.length === 0 && <p>Nenhuma promoção ainda.</p>}
      <ul className={comuns.lista}>
        {ofertas.map((oferta) => (
          <li key={oferta.id}>
            <h2>{oferta.titulo}</h2>
            <p className={estilos.situacao}>
              {oferta.vencida && oferta.situacao !== "devolvida" ? "Vencida" : SITUACOES[oferta.situacao]}
            </p>
            {oferta.situacao === "devolvida" && (
              <>
                <p className={estilos.motivo}>{oferta.motivo}</p>
                <p>
                  <Link
                    href={`/parceiro/promocoes/${oferta.id}`}
                    className={estilos.corrigir}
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
    </main>
  );
}
