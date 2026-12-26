import Link from "next/link";
import { NOME_PRODUTO } from "@/config/produto";
import estilos from "./page.module.css";

const PASSOS = [
  { titulo: "O RH libera o acesso", texto: "A empresa envia a lista de quem participa." },
  { titulo: "Você escolhe a oferta", texto: "Busque por categoria e cidade." },
  { titulo: "O caixa valida o cupom", texto: "Mostre o código na loja e pague menos." },
];

export default function PaginaInicial() {
  return (
    <main className={estilos.pagina}>
      <p className="nome-do-produto">{NOME_PRODUTO}</p>
      <h1>Descontos perto do trabalho, oferecidos pela sua empresa</h1>
      <Link href="/entrar" className="botao">
        Entrar
      </Link>
      <p className={estilos.caixa}>
        Atende em uma loja parceira? <Link href="/loja">Valide um cupom</Link>
      </p>
      <ol className={estilos.passos}>
        {PASSOS.map(({ titulo, texto }) => (
          <li key={titulo}>
            <h2>{titulo}</h2>
            <p>{texto}</p>
          </li>
        ))}
      </ol>
      <p className={estilos.aviso}>
        Projeto em construção. Marcas, empresas e pessoas são fictícias.
      </p>
    </main>
  );
}
