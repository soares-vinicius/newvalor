import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { ResumoDaPromocao } from "@/app/resumo-da-promocao";
import { listarEmAnalise } from "@/ofertas/aprovacao";
import { listarMudancas } from "@/ofertas/mudancas";
import daEquipe from "../admin.module.css";
import { Decisao } from "./decisao";
import { Fila } from "./fila";
import estilos from "./promocoes.module.css";

export const metadata: Metadata = { title: "Promoções para aprovar" };

export default async function PaginaDeAprovacao() {
  const ofertas = await listarEmAnalise(await exigirPapel("admin"));
  return (
    <Moldura papel="admin" atual="promocoes" estreita>
      <h1>Promoções para aprovar</h1>
      <p>
        <Link href="/admin/promocoes/todas" className={`link ${daEquipe.editar}`}>
          Ver todas as promoções
        </Link>
      </p>
      <Fila>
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
