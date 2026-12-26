import Image from "next/image";
import { categoriaConhecida } from "@/ofertas/categorias";
import estilos from "./foto.module.css";

/** Foto ilustrativa da categoria. O leitor de tela a ignora: ela não diz nada sobre a promoção em si. */
export function Foto({ categoria, sizes, prioridade }: { categoria: string; sizes: string; prioridade?: boolean }) {
  return (
    <Image
      src={`/fotos/${categoriaConhecida(categoria)}.webp`}
      alt=""
      width={800}
      height={500}
      sizes={sizes}
      loading={prioridade ? "eager" : "lazy"}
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
