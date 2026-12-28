import Link from "next/link";
import { formatarCentavos, formatarData } from "@/comum/formatar";
import type { OfertaNoCatalogo } from "@/ofertas/buscar";
import { nomeDaCategoria } from "@/ofertas/categorias";
import { descreverVantagem } from "@/ofertas/vantagem";
import { Foto, SeloDaMarca } from "../foto";
import estilos from "./cartao.module.css";
import { Icone } from "../icone";
import { Favoritar } from "./favoritar";

type Props = { oferta: OfertaNoCatalogo; favoritar?: boolean; prioridade?: boolean };

/** O cartão inteiro leva à promoção, mas o link é só o título, para o leitor de tela dizer uma coisa só. */
export function CartaoDaOferta({ oferta, favoritar, prioridade }: Props) {
  const { id, titulo, marca, categoria, fim, imagemId, cidades, favorita, situacao, conferidaEm, precoInicialCentavos } = oferta;
  return (
    <li className={estilos.cartao}>
      <div className={estilos.foto}>
        <Foto
          categoria={categoria}
          imagemId={imagemId}
          sizes="(min-width: 60rem) 20rem, (min-width: 38rem) 50vw, 100vw"
          prioridade={prioridade}
        />
        <SeloDaMarca marca={marca} />
        <EtiquetaDaSituacao situacao={situacao} />
      </div>
      <div className={estilos.texto}>
        <h2>
          <Link href={`/clube/${id}`}>{titulo}</Link>
        </h2>
        <p>{marca}</p>
        <p className={estilos.desconto}>{descreverVantagem(oferta)}</p>
        {precoInicialCentavos && <p className={estilos.detalhe}>A partir de {formatarCentavos(precoInicialCentavos)}</p>}
        <p className={estilos.detalhe}>
          {nomeDaCategoria(categoria)}, em {resumirCidades(cidades)}
        </p>
        <p className={estilos.detalhe}>Vale até {formatarData(fim)}</p>
        {conferidaEm && <SeloDeConferida em={conferidaEm} />}
        <span className={`botao ${estilos.abrir}`} aria-hidden="true">
          Ver promoção
        </span>
      </div>
      {favoritar && <Favoritar tipo="oferta" id={id} nome={titulo} marcado={favorita} compacto />}
    </li>
  );
}

const SITUACOES = { ativada: "Ativado", resgatada: "Resgatado", usada: "Já usado" };

/** A promoção que a pessoa já pegou continua na lista, com esta etiqueta. */
export function EtiquetaDaSituacao({ situacao }: Pick<OfertaNoCatalogo, "situacao">) {
  if (!situacao) return null;
  return <strong className={estilos.situacao}>{SITUACOES[situacao]}</strong>;
}

/** Diz só a data: se foi a equipe ou um cupom aceito, a pessoa que usou não aparece. */
export function SeloDeConferida({ em }: { em: Date }) {
  return (
    <p className={estilos.conferida}>
      <Icone nome="conferida" /> Conferida em {formatarData(em)}
    </p>
  );
}

/** Marca com muitas lojas não pode encher a tela de cidades. */
export function resumirCidades(cidades: string[]): string {
  if (cidades.length <= 3) return cidades.join(", ");
  return `${cidades.slice(0, 2).join(", ")} e mais ${cidades.length - 2} cidades`;
}
