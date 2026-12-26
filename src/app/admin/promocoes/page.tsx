import type { Metadata } from "next";
import { exigirPapel } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import { NavegacaoDaEquipe } from "@/app/navegacao";
import { ResumoDaPromocao } from "@/app/resumo-da-promocao";
import { listarEmAnalise } from "@/ofertas/aprovacao";
import comuns from "../marcas/marcas.module.css";
import { Decisao } from "./decisao";
import { Fila } from "./fila";

export const metadata: Metadata = { title: "Promoções para aprovar" };

export default async function PaginaDeAprovacao() {
  const ofertas = await listarEmAnalise(await exigirPapel("admin"));
  return (
    <main className={comuns.pagina}>
      <Cabecalho />
      <NavegacaoDaEquipe atual="promocoes" />
      <h1>Promoções para aprovar</h1>
      <Fila>
        {ofertas.length === 0 && <p>Nenhuma promoção esperando.</p>}
        <ul className={comuns.lista}>
          {ofertas.map((oferta) => (
            <li key={oferta.id}>
              <h2>{oferta.titulo}</h2>
              <p>{oferta.marca}</p>
              <ResumoDaPromocao oferta={oferta} />
              <Decisao ofertaId={oferta.id} envio={oferta.envio} titulo={oferta.titulo} vencida={oferta.vencida} />
            </li>
          ))}
        </ul>
      </Fila>
    </main>
  );
}
