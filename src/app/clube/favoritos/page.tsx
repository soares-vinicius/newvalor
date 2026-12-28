import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { AVISOS_POR_SEMANA } from "@/avisos/avisos";
import { chavePublica } from "@/avisos/enviar";
import { SeloDaMarca } from "@/app/foto";
import { Icone } from "@/app/icone";
import { Moldura } from "@/app/moldura";
import { listarFavoritos } from "@/favoritos/favoritos";
import { CartaoDaOferta } from "../cartao";
import cartao from "../cartao.module.css";
import { endereco } from "../endereco";
import { AvisarDaLoja, Favoritar } from "../favoritar";
import { AvisosNoCelular, Instalar } from "../no-celular";
import { marcarComoVistas } from "./acoes";
import estilos from "./favoritos.module.css";

export const metadata: Metadata = { title: "Favoritos" };

export default async function PaginaDeFavoritos() {
  const contexto = await exigirPapel("colaborador");
  const { novas, lojas, ofertas, lidoEm } = await listarFavoritos(contexto);
  // O banco conta microssegundos e a página não: sem este 1 ms, a última promoção lida poderia continuar como nova.
  const ate = new Date(lidoEm.getTime() + 1).toISOString();
  return (
    <Moldura papel="colaborador" atual="favoritos">
      <h1>Favoritos</h1>
      <p>Só você vê esta página. Sua empresa não sabe o que você marcou.</p>

      {novas.length > 0 && (
        <section aria-labelledby="novas" className={estilos.secao}>
          <div className={estilos.topo}>
            <h2 id="novas" className={estilos.titulo}>
              <Icone nome="avisos" />
              Novas nas suas lojas ({novas.length})
            </h2>
            <form action={marcarComoVistas}>
              <input type="hidden" name="lidoEm" value={ate} />
              <button className="botao-de-texto">Marcar como vistas</button>
            </form>
          </div>
          <ul className={cartao.lista}>
            {novas.map((oferta) => (
              <CartaoDaOferta key={oferta.id} oferta={oferta} favoritar />
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="lojas" className={estilos.secao}>
        <h2 id="lojas" className={estilos.titulo}>
          Lojas
        </h2>
        {lojas.length === 0 ? (
          <p>Abra uma promoção e toque em “Loja favorita”. Depois você escolhe se quer aviso das novas.</p>
        ) : (
          <>
            <p>Os avisos aparecem na página de promoções e, se você ligar, também no celular.</p>
            <ul className={estilos.lojas}>
              {lojas.map(({ id, nome, avisa, promocoes }) => (
                <li key={id} className="cartao">
                  <div className={estilos.loja}>
                    <SeloDaMarca marca={nome} />
                    <div>
                      <h3>{nome}</h3>
                      {promocoes === 0 ? (
                        <p>Sem promoções agora</p>
                      ) : (
                        <Link href={endereco({ marca: nome })} className="link">
                          {promocoes === 1 ? "Ver 1 promoção" : `Ver ${promocoes} promoções`}
                        </Link>
                      )}
                    </div>
                    <Favoritar tipo="loja" id={id} nome={nome} marcado compacto />
                  </div>
                  <AvisarDaLoja id={id} nome={nome} marcado={avisa} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section aria-labelledby="celular" className={estilos.secao}>
        <h2 id="celular" className={estilos.titulo}>
          <Icone nome="avisos" />
          No celular
        </h2>
        <p>
          Receba até {AVISOS_POR_SEMANA} avisos por semana, só de promoções novas das lojas em que você ligou o aviso.
          {!lojas.some(({ avisa }) => avisa) && " Você ainda não ligou o aviso de nenhuma loja."}
        </p>
        <AvisosNoCelular chave={chavePublica()} />
        <Instalar />
      </section>

      <section aria-labelledby="promocoes" className={estilos.secao}>
        <h2 id="promocoes" className={estilos.titulo}>
          Promoções
        </h2>
        {ofertas.length === 0 ? (
          <p>Toque no coração de uma promoção para guardar aqui. As que vencem saem da lista.</p>
        ) : (
          <ul className={cartao.lista}>
            {ofertas.map((oferta) => (
              <CartaoDaOferta key={oferta.id} oferta={oferta} favoritar />
            ))}
          </ul>
        )}
      </section>
      <p className={estilos.secao}>
        <Link href="/clube" className="link">
          Ver todas as promoções
        </Link>
      </p>
    </Moldura>
  );
}
