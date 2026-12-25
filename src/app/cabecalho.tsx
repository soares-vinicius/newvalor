import { sair } from "@/app/entrar/acoes";
import { NOME_PRODUTO } from "@/config/produto";
import estilos from "./cabecalho.module.css";

/** Topo das telas de quem já entrou. */
export function Cabecalho() {
  return (
    <header className={estilos.cabecalho}>
      <p className="nome-do-produto">{NOME_PRODUTO}</p>
      <form action={sair}>
        <button className={estilos.sair}>Sair</button>
      </form>
    </header>
  );
}
