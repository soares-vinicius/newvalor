import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { cache } from "react";
import { Etiquetas } from "@/app/etiquetas";
import { enderecoDaImagem, Foto, SeloDaMarca } from "@/app/foto";
import { TopoPublico } from "@/app/moldura";
import { formatarCentavos, formatarData } from "@/comum/formatar";
import { variavel } from "@/config/ambiente";
import { NOME_PRODUTO } from "@/config/produto";
import { buscarPublica, type OfertaPublica } from "@/ofertas/buscar";
import { enderecoPublico, idDoEndereco } from "@/ofertas/endereco";
import { exemploDePreco } from "@/ofertas/exemplo";
import { LIMITES } from "@/ofertas/validar";
import { descreverVantagem } from "@/ofertas/vantagem";
import estilos from "./promocao.module.css";

type Props = { params: Promise<{ endereco: string }> };

/** Os dados e a página pedem a mesma promoção; o banco responde uma vez só. */
const buscar = cache(async (endereco: string) => {
  const id = idDoEndereco(endereco);
  return id ? buscarPublica(id) : null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const oferta = await buscar((await params).endereco);
  if (!oferta) return { title: "Promoção indisponível", robots: { index: false } };
  const title = oferta.tituloBusca || `${oferta.titulo}, ${oferta.marca}`;
  const description = oferta.descricaoBusca || encurtar(oferta.descricao) || resumir(oferta);
  const url = enderecoPublico(oferta);
  return {
    metadataBase: new URL(variavel("SITE_URL")),
    title,
    description,
    keywords: oferta.etiquetas,
    alternates: { canonical: url },
    // Título, texto e imagem de quando o endereço é compartilhado em uma conversa.
    openGraph: {
      type: "website",
      locale: "pt_BR",
      siteName: NOME_PRODUTO,
      title,
      description,
      url,
      images: oferta.imagemId ? [{ url: enderecoDaImagem(oferta.imagemId), alt: oferta.imagemDescricao }] : undefined,
    },
  };
}

export default async function PaginaPublica({ params }: Props) {
  const { endereco } = await params;
  const oferta = await buscar(endereco);
  if (!oferta) notFound();
  // O nome da promoção pode ter mudado; o endereço antigo leva ao novo.
  if (`/promocao/${endereco}` !== enderecoPublico(oferta)) permanentRedirect(enderecoPublico(oferta));
  const exemplo = exemploDePreco(oferta);
  return (
    <>
      <TopoPublico>
        <Link href="/entrar" className="botao">
          Entrar
        </Link>
      </TopoPublico>
      <main className={estilos.pagina}>
        <div className={estilos.foto}>
          <Foto
            categoria={oferta.categoria}
            imagemId={oferta.imagemId}
            descricao={oferta.imagemDescricao}
            sizes="(min-width: 48rem) 44rem, 100vw"
            prioridade
          />
          <SeloDaMarca marca={oferta.marca} />
        </div>
        <h1>{oferta.titulo}</h1>
        <p>{oferta.marca}</p>
        <p className={estilos.desconto}>{descreverVantagem(oferta)}</p>
        {exemplo && <p>{exemplo}</p>}
        <p>
          Vale até {formatarData(oferta.fim)}, em {oferta.cidades.join(", ")}
        </p>
        {oferta.precoInicialCentavos && <p>A partir de {formatarCentavos(oferta.precoInicialCentavos)}</p>}
        {oferta.naoValePara && (
          <p className={estilos.descricao}>
            <strong>Não vale para:</strong> {oferta.naoValePara}
          </p>
        )}
        {oferta.descricao && <p className={estilos.descricao}>{oferta.descricao}</p>}
        <Etiquetas etiquetas={oferta.etiquetas} />
        <section className={`cartao ${estilos.chamada}`} aria-labelledby="usar">
          <h2 id="usar">Para usar esta promoção</h2>
          <p>Ela é para quem participa da {NOME_PRODUTO} pela empresa em que trabalha.</p>
          <Link href="/entrar" className="botao">
            Entrar e usar
          </Link>
        </section>
      </main>
    </>
  );
}

function resumir(oferta: OfertaPublica): string {
  const { marca, cidades, fim } = oferta;
  return encurtar(`${descreverVantagem(oferta)} em ${marca}, ${cidades.join(", ")}. Vale até ${formatarData(fim)}.`);
}

/** Corta na última palavra inteira que cabe no resultado do buscador. */
function encurtar(texto: string): string {
  const linha = texto.replace(/\s+/g, " ").trim();
  if (linha.length <= LIMITES.descricaoBusca) return linha;
  return `${linha.slice(0, LIMITES.descricaoBusca - 1).replace(/\s+\S*$/, "")}…`;
}
