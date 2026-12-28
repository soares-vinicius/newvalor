import Image from "next/image";
import { NOME_PRODUTO } from "@/config/produto";
import claro from "../../public/marca/simbolo-sobre-azul.png";
import oficial from "../../public/marca/simbolo.png";

/** Símbolo e nome, que herda a cor de quem o contém. Sobre o azul da marca, a fita azul do símbolo sumiria e fica branca. */
export function Logo({ sobreAzul = false }: { sobreAzul?: boolean }) {
  return (
    <span className="logo">
      <Image src={sobreAzul ? claro : oficial} alt="" width={30} height={30} loading="eager" />
      {NOME_PRODUTO}
    </span>
  );
}
