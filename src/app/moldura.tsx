import Link from "next/link";
import type { ReactNode } from "react";
import type { Papel } from "@/acesso/contexto";
import { sair } from "@/app/entrar/acoes";
import { Icone, type NomeDoIcone } from "./icone";
import { Logo } from "./logo";
import estilos from "./moldura.module.css";

type Pagina = { icone: NomeDoIcone; endereco: string; rotulo: string };

const PROMOCOES: Pagina = { icone: "promocoes", endereco: "/clube", rotulo: "Promoções" };
const ASSISTENTE: Pagina = { icone: "assistente", endereco: "/assistente", rotulo: "Assistente de IA" };

/** No máximo quatro por perfil: é o que cabe na barra do celular. */
const PAGINAS: Record<Papel, Pagina[]> = {
  colaborador: [
    PROMOCOES,
    { icone: "favoritos", endereco: "/clube/favoritos", rotulo: "Favoritos" },
    { icone: "cupons", endereco: "/clube/cupons", rotulo: "Meus cupons" },
    ASSISTENTE,
  ],
  rh: [
    PROMOCOES,
    { icone: "colaboradores", endereco: "/rh/colaboradores", rotulo: "Colaboradores" },
    { icone: "painel", endereco: "/rh/painel", rotulo: "Painel" },
    ASSISTENTE,
  ],
  parceiro: [
    { icone: "lojas", endereco: "/parceiro", rotulo: "Lojas" },
    { icone: "promocoes", endereco: "/parceiro/promocoes", rotulo: "Promoções" },
  ],
  admin: [
    { icone: "empresas", endereco: "/admin/empresas", rotulo: "Empresas" },
    { icone: "marcas", endereco: "/admin/marcas", rotulo: "Marcas" },
    { icone: "promocoes", endereco: "/admin/promocoes", rotulo: "Promoções" },
    { icone: "equipe", endereco: "/admin/equipe", rotulo: "Equipe" },
  ],
};

type Props = {
  /** Sem perfil, a tela não mostra o menu: serve para quem precisa decidir algo antes de seguir. */
  papel?: Papel;
  atual?: NomeDoIcone;
  /** Para telas de leitura ou com um formulário só. */
  estreita?: boolean;
  children: ReactNode;
};

/** Estrutura das telas de quem já entrou: menu ao lado no computador e embaixo no celular. */
export function Moldura({ papel, atual, estreita, children }: Props) {
  return (
    <div className={papel ? `${estilos.moldura} ${estilos.comMenu}` : estilos.moldura}>
      <header className={estilos.barra}>
        <Logo />
        {papel && (
          <nav aria-label="Menu" className={estilos.menu}>
            {PAGINAS[papel].map(({ icone, endereco, rotulo }) => (
              <Link key={icone} href={endereco} aria-current={icone === atual ? "page" : undefined}>
                <Icone nome={icone} tamanho={22} />
                {rotulo}
              </Link>
            ))}
          </nav>
        )}
        <div className={estilos.conta}>
          {papel && (
            <Link href="/perfil" className={estilos.perfil} aria-current={atual === "perfil" ? "page" : undefined}>
              <Icone nome="perfil" tamanho={22} />
              Meu perfil
            </Link>
          )}
          <form action={sair}>
            <button className={estilos.sair}>Sair</button>
          </form>
        </div>
      </header>
      <main className={estreita ? `${estilos.conteudo} ${estilos.estreita}` : estilos.conteudo}>{children}</main>
    </div>
  );
}

/** Topo das telas abertas a qualquer pessoa. */
export function TopoPublico({ children }: { children?: ReactNode }) {
  return (
    <header className={estilos.publico}>
      <Link href="/" className={estilos.inicio}>
        <Logo />
      </Link>
      {children}
    </header>
  );
}
