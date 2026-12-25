import Link from "next/link";
import estilos from "./navegacao.module.css";

const PAGINAS = [
  { id: "empresas", rotulo: "Empresas" },
  { id: "marcas", rotulo: "Marcas" },
] as const;

export function NavegacaoDaEquipe({ atual }: { atual: (typeof PAGINAS)[number]["id"] }) {
  return (
    <nav aria-label="Áreas da equipe" className={estilos.navegacao}>
      {PAGINAS.map(({ id, rotulo }) => (
        <Link key={id} href={`/admin/${id}`} aria-current={id === atual ? "page" : undefined}>
          {rotulo}
        </Link>
      ))}
    </nav>
  );
}
