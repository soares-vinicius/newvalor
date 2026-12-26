import Link from "next/link";
import { Icone, type NomeDoIcone } from "./icone";
import estilos from "./navegacao.module.css";

const DA_EQUIPE = {
  empresas: { endereco: "/admin/empresas", rotulo: "Empresas" },
  marcas: { endereco: "/admin/marcas", rotulo: "Marcas" },
  promocoes: { endereco: "/admin/promocoes", rotulo: "Promoções" },
};
const DO_PARCEIRO = {
  lojas: { endereco: "/parceiro", rotulo: "Lojas" },
  promocoes: { endereco: "/parceiro/promocoes", rotulo: "Promoções" },
};

export function NavegacaoDaEquipe({ atual }: { atual: keyof typeof DA_EQUIPE }) {
  return <Navegacao nome="Áreas da equipe" paginas={DA_EQUIPE} atual={atual} />;
}

export function NavegacaoDoParceiro({ atual }: { atual: keyof typeof DO_PARCEIRO }) {
  return <Navegacao nome="Áreas do Parceiro" paginas={DO_PARCEIRO} atual={atual} />;
}

type Props = { nome: string; paginas: Partial<Record<NomeDoIcone, { endereco: string; rotulo: string }>>; atual: string };

function Navegacao({ nome, paginas, atual }: Props) {
  return (
    <nav aria-label={nome} className={estilos.navegacao}>
      {Object.entries(paginas).map(([id, { endereco, rotulo }]) => (
        <Link key={id} href={endereco} aria-current={id === atual ? "page" : undefined}>
          <Icone nome={id as NomeDoIcone} />
          {rotulo}
        </Link>
      ))}
    </nav>
  );
}
