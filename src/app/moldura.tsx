import Link from "next/link";
import type { ReactNode } from "react";
import type { Papel } from "@/acesso/contexto";
import { Icone, type NomeDoIcone } from "./icone";
import { Logo } from "./logo";
import estilos from "./moldura.module.css";
import { Sair } from "./sair";

type Pagina = { icone: NomeDoIcone; endereco: string; rotulo: string };

const PROMOCOES: Pagina = { icone: "promocoes", endereco: "/clube", rotulo: "Promoções" };
const PERFIL: Pagina = { icone: "perfil", endereco: "/perfil", rotulo: "Perfil" };
const FAVORITOS: Pagina = { icone: "favoritos", endereco: "/clube/favoritos", rotulo: "Favoritos" };
const ASSISTENTE: Pagina = { icone: "assistente", endereco: "/assistente", rotulo: "Assistente de IA" };

/** No máximo quatro por perfil: é o que cabe na barra do celular. */
const PAGINAS: Record<Papel, Pagina[]> = {
  colaborador: [
    { icone: "casa", endereco: "/inicio", rotulo: "Início" },
    { ...PROMOCOES, rotulo: "Explorar" },
    { icone: "cupons", endereco: "/clube/cupons", rotulo: "Carteira" },
    PERFIL,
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
  // O perfil do funcionário fica no menu, então o canto da tela leva aos favoritos.
  const atalho = papel === "colaborador" ? FAVORITOS : { ...PERFIL, rotulo: "Meu perfil" };
  return (
    <div className={papel ? `${estilos.moldura} ${estilos.comMenu}` : estilos.moldura}>
      <header className={estilos.barra}>
        <Logo sobreAzul />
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
            <Link href={atalho.endereco} className={estilos.perfil} aria-current={atual === atalho.icone ? "page" : undefined}>
              <Icone nome={atalho.icone} tamanho={22} />
              {atalho.rotulo}
            </Link>
          )}
          <Sair className={estilos.sair} />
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
