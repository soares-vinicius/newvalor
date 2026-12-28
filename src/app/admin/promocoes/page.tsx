import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { ResumoDaPromocao } from "@/app/resumo-da-promocao";
import { formatarData } from "@/comum/formatar";
import { listarEmAnalise } from "@/ofertas/aprovacao";
import { listarRecusas, type OfertaComRecusas } from "@/ofertas/garantia";
import { listarMudancas } from "@/ofertas/mudancas";
import daEquipe from "../admin.module.css";
import { Conferencia } from "./conferencia";
import { Decisao } from "./decisao";
import { Fila } from "./fila";
import estilos from "./promocoes.module.css";

export const metadata: Metadata = { title: "Promoções para aprovar" };

export default async function PaginaDeAprovacao() {
  const contexto = await exigirPapel("admin");
  const [ofertas, recusas] = await Promise.all([listarEmAnalise(contexto), listarRecusas(contexto)]);
  return (
    <Moldura papel="admin" atual="promocoes" estreita>
      <h1>Promoções para aprovar</h1>
      <p>
        <Link href="/admin/promocoes/todas" className={`link ${daEquipe.editar}`}>
          Ver todas as promoções
        </Link>
      </p>
      <Fila>
        {recusas.length > 0 && (
          <section className={estilos.recusas} aria-labelledby="recusas">
            <h2 id="recusas">Cupons recusados na loja</h2>
            <p>Ligue para a loja e confira em até um dia útil. Com duas pessoas em sete dias, a promoção sai do ar sozinha.</p>
            <ul className="cartoes">
              {recusas.map((oferta) => (
                <Recusa key={oferta.id} oferta={oferta} />
              ))}
            </ul>
          </section>
        )}
        {recusas.length > 0 && <h2>Esperando aprovação</h2>}
        {ofertas.length === 0 && <p>Nenhuma promoção esperando.</p>}
        <ul className="cartoes">
          {ofertas.map((oferta) => (
            <li key={oferta.id} className="cartao">
              <h2>{oferta.titulo}</h2>
              <p>{oferta.marca}</p>
              {oferta.antes && (
                <div className={estilos.mudancas}>
                  <p>
                    <strong>Mudança em promoção já aprovada.</strong> A versão atual continua valendo até você aprovar.
                  </p>
                  <ul>
                    {listarMudancas(oferta.antes, oferta).map(({ nome, antes }) => (
                      <li key={nome}>
                        {nome}: antes era <q>{antes}</q>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <ResumoDaPromocao oferta={oferta} />
              <Link href={`/admin/promocoes/${oferta.antes?.id ?? oferta.id}`} className={`link ${daEquipe.editar}`} aria-label={`Editar: ${oferta.titulo}`}>
                Editar
              </Link>
              <Decisao ofertaId={oferta.id} envio={oferta.envio} titulo={oferta.titulo} vencida={oferta.vencida} />
            </li>
          ))}
        </ul>
      </Fila>
    </Moldura>
  );
}

function Recusa({ oferta: { id, titulo, marca, suspensa, pessoas, ultima, lojas } }: { oferta: OfertaComRecusas }) {
  return (
    <li className="cartao">
      <h3>{titulo}</h3>
      <p>{marca}</p>
      <p>
        <span className="etiqueta">{suspensa ? "Fora do ar" : "Ainda no ar"}</span>
      </p>
      {ultima && (
        <p>
          {pessoas === 1 ? "1 pessoa avisou" : `${pessoas} pessoas avisaram`}. Último aviso em {formatarData(ultima)}.
        </p>
      )}
      <p>
        {lojas.length === 0
          ? "Ninguém disse em qual loja."
          : `Onde: ${lojas.map(({ nome, recusas }) => `${nome} (${recusas})`).join("; ")}`}
      </p>
      <Link href={`/admin/promocoes/${id}`} className={`link ${daEquipe.editar}`} aria-label={`Editar: ${titulo}`}>
        Editar
      </Link>
      <Conferencia ofertaId={id} titulo={titulo} suspensa={suspensa} />
    </li>
  );
}
