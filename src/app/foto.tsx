import Image from "next/image";
import { categoriaConhecida } from "@/ofertas/categorias";
import estilos from "./foto.module.css";

export const LARGURA_DA_IMAGEM = 960;
export const ALTURA_DA_IMAGEM = 600;

export const enderecoDaImagem = (imagemId: string) => `/api/imagens/${imagemId}`;

type Props = {
  categoria: string;
  /** Imagem que o Parceiro enviou. Sem ela, aparece a foto da categoria. */
  imagemId?: string | null;
  /** O que a imagem do Parceiro mostra, para quem usa leitor de tela. */
  descricao?: string;
  sizes: string;
  prioridade?: boolean;
};

/** A foto da categoria é só ilustrativa, e o leitor de tela a ignora: ela não diz nada sobre a promoção em si. */
export function Foto({ categoria, imagemId, descricao = "", sizes, prioridade }: Props) {
  const carregar = prioridade ? "eager" : "lazy";
  if (imagemId) {
    return (
      // Já chega reduzida, e só abre para quem pode ver a promoção: o otimizador do Next não tem a sessão da pessoa.
      <Image
        src={enderecoDaImagem(imagemId)}
        alt={descricao}
        width={LARGURA_DA_IMAGEM}
        height={ALTURA_DA_IMAGEM}
        unoptimized
        loading={carregar}
        className={estilos.foto}
      />
    );
  }
  return (
    <Image
      src={`/fotos/${categoriaConhecida(categoria)}.webp`}
      alt=""
      width={800}
      height={500}
      sizes={sizes}
      loading={carregar}
      className={estilos.foto}
    />
  );
}

/** Iniciais no lugar do logotipo: o clube ainda não recebe a imagem de cada marca. */
export function SeloDaMarca({ marca }: { marca: string }) {
  const [primeira = "", segunda = ""] = marca.trim().split(/\s+/);
  const iniciais = [...primeira].slice(0, 1).concat([...segunda].slice(0, 1)).join("");
  return (
    <span className={estilos.selo} aria-hidden="true">
      {iniciais.toLocaleUpperCase("pt-BR")}
    </span>
  );
}
