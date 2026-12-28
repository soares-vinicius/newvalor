import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPessoaDeEmpresa } from "@/acesso/exigir";
import { Etiquetas } from "@/app/etiquetas";
import { Foto, SeloDaMarca } from "@/app/foto";
import { Icone, type NomeDoIcone } from "@/app/icone";
import { Moldura } from "@/app/moldura";
import { formatarCentavos, formatarData } from "@/comum/formatar";
import { buscarLojaFavorita } from "@/favoritos/favoritos";
import { buscarCondicoes, buscarOfertas, type LojaDaOferta } from "@/ofertas/buscar";
import { exemploDePreco } from "@/ofertas/exemplo";
import { descreverVantagem } from "@/ofertas/vantagem";
import { CartaoDaOferta, EtiquetaDaSituacao, SeloDeConferida } from "../cartao";
import { AvisarDaLoja, Favoritar } from "../favoritar";
import cartao from "../cartao.module.css";
import { BotaoDeCupom } from "./gerar";
import estilos from "./condicoes.module.css";

export const metadata: Metadata = { title: "Regras da promoção" };

/** Com mais lojas que isto, o resto fica recolhido para as regras caberem na tela. */
const LOJAS_VISIVEIS = 3;
const PARECIDAS = 3;

export default async function PaginaDaPromocao({ params }: { params: Promise<{ id: string }> }) {
  const contexto = await exigirPessoaDeEmpresa();
  const oferta = await buscarCondicoes(contexto, (await params).id);
  if (!oferta) notFound();
  const pessoa = contexto.papel === "colaborador" ? contexto : null;
  const loja = pessoa && (await buscarLojaFavorita(pessoa, oferta.marcaId));
  const aberto = oferta.situacao === "ativada" || oferta.situacao === "resgatada";
  // Uma a mais, porque a própria promoção pode vir na lista.
  const { ofertas } = await buscarOfertas(contexto, { categoria: oferta.categoria }, { limite: PARECIDAS + 1 });
  const parecidas = ofertas.filter(({ id }) => id !== oferta.id).slice(0, PARECIDAS);
  const exemplo = exemploDePreco(oferta);
  const doCodigo = oferta.forma === "codigo";
  const visiveis = oferta.lojas.slice(0, LOJAS_VISIVEIS);
  const outras = oferta.lojas.slice(LOJAS_VISIVEIS);
  return (
    <Moldura papel={contexto.papel} atual="promocoes">
      <div className={estilos.pagina}>
        <div className={estilos.titulo}>
          <h1>{oferta.titulo}</h1>
          <p>{oferta.marca}</p>
          {oferta.conferidaEm && <SeloDeConferida em={oferta.conferidaEm} />}
        </div>
        <div className={estilos.foto}>
          <Foto
            categoria={oferta.categoria}
            imagemId={oferta.imagemId}
            descricao={oferta.imagemDescricao}
            sizes="(min-width: 60rem) 50rem, 100vw"
            prioridade
          />
          <SeloDaMarca marca={oferta.marca} />
          <EtiquetaDaSituacao situacao={oferta.situacao} />
        </div>
        <dl className={`cartao ${estilos.regras}`}>
          <div className={oferta.desconto ? undefined : estilos.larga}>
            <Rotulo icone="promocoes">{oferta.desconto ? "Desconto" : "Vantagem"}</Rotulo>
            <dd className={oferta.beneficio ? estilos.beneficio : estilos.desconto}>
              {oferta.desconto ? `${oferta.desconto}%` : descreverVantagem(oferta)}
            </dd>
          </div>
          <div>
            <Rotulo icone="validade">Vale até</Rotulo>
            <dd>{formatarData(oferta.fim)}</dd>
          </div>
          <div>
            <Rotulo icone="limite">Limite</Rotulo>
            <dd>{doCodigo ? "1 código por pessoa" : oferta.limitePorPessoa === 1 ? "1 uso por pessoa" : `${oferta.limitePorPessoa} usos por pessoa`}</dd>
          </div>
          <div className={estilos.lojas}>
            <Rotulo icone="local">{oferta.lojas.length === 1 ? "Loja" : "Lojas"}</Rotulo>
            <dd>
              <Lojas lojas={visiveis} />
              {outras.length > 0 && (
                <details>
                  <summary>{outras.length === 1 ? "Mais 1 loja" : `Mais ${outras.length} lojas`}</summary>
                  <Lojas lojas={outras} />
                </details>
              )}
            </dd>
          </div>
        </dl>
        <section aria-labelledby="cupom" className={estilos.cupom}>
          <h2 id="cupom">{doCodigo ? (aberto ? "Seu código está pronto" : "Código promocional") : aberto ? "Seu cupom está pronto" : "Cupom"}</h2>
          <div className={estilos.antes}>
            {oferta.naoValePara && (
              <p className={estilos.naoVale}>
                <strong>Não vale para:</strong> {oferta.naoValePara}
              </p>
            )}
            {oferta.precoInicialCentavos && (
              <p>
                <strong>A partir de</strong> {formatarCentavos(oferta.precoInicialCentavos)}, já com a vantagem.
              </p>
            )}
            {exemplo && (
              <p>
                <strong>Exemplo:</strong> {exemplo}
              </p>
            )}
          </div>
          {contexto.papel === "rh" && <p>{doCodigo ? "Só os funcionários pegam o código." : "Só os funcionários geram cupons."}</p>}
          {oferta.situacao === "usada" && <p>Você já usou esta promoção o máximo de vezes.</p>}
          {pessoa &&
            oferta.situacao !== "usada" &&
            (aberto ? (
              <>
                <p>{doCodigo ? "Informe o código na hora da compra." : "Mostre o código a quem atende no caixa."}</p>
                <Link href="/clube/cupons" className={`botao ${estilos.acao}`}>
                  {doCodigo ? "Ver meu código" : "Ver meu cupom"}
                </Link>
              </>
            ) : (
              <BotaoDeCupom ofertaId={oferta.id} forma={oferta.forma} />
            ))}
        </section>
        {pessoa && (
          <section aria-label="Favoritos" className={estilos.favoritos}>
            <Favoritar tipo="oferta" id={oferta.id} nome={oferta.titulo} marcado={oferta.favorita} />
            <Favoritar tipo="loja" id={oferta.marcaId} nome={oferta.marca} marcado={Boolean(loja)} />
            {loja && <AvisarDaLoja id={oferta.marcaId} nome={oferta.marca} marcado={loja.avisa} />}
          </section>
        )}
        {(oferta.descricao || oferta.etiquetas.length > 0) && (
          <section aria-labelledby="sobre" className={`cartao ${estilos.sobre}`}>
            <h2 id="sobre">Sobre a promoção</h2>
            <p>{oferta.descricao}</p>
            <Etiquetas etiquetas={oferta.etiquetas} />
          </section>
        )}
        <div className={estilos.parecidas}>
          {parecidas.length > 0 && (
            <>
              <h2 className="titulo-da-secao">
                Promoções parecidas
              </h2>
              <ul className={cartao.lista}>
                {parecidas.map((parecida) => (
                  <CartaoDaOferta key={parecida.id} oferta={parecida} favoritar={pessoa !== null} />
                ))}
              </ul>
            </>
          )}
          <p className={estilos.voltar}>
            <Link href="/clube" className="link">
              Ver todas as promoções
            </Link>
          </p>
        </div>
      </div>
    </Moldura>
  );
}

function Rotulo({ icone, children }: { icone: NomeDoIcone; children: string }) {
  return (
    <dt>
      <Icone nome={icone} />
      {children}
    </dt>
  );
}

function Lojas({ lojas }: { lojas: LojaDaOferta[] }) {
  return (
    <ul>
      {lojas.map(({ id, nome, cidade }) => (
        <li key={id}>
          {nome}, {cidade}
        </li>
      ))}
    </ul>
  );
}
