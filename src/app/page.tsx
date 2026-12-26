import Link from "next/link";
import { CATEGORIAS } from "@/ofertas/categorias";
import { Foto } from "./foto";
import { Icone } from "./icone";
import { TopoPublico } from "./moldura";
import estilos from "./page.module.css";

const PASSOS = [
  { titulo: "O RH libera o acesso", texto: "A empresa envia a lista de quem participa." },
  { titulo: "Você escolhe a oferta", texto: "Busque por categoria e cidade." },
  { titulo: "O caixa valida o cupom", texto: "Mostre o código na loja e pague menos." },
];

const PARA_EMPRESAS = [
  { icone: "colaboradores", titulo: "Lista pronta em minutos", texto: "Importe a planilha ou cadastre uma pessoa por vez." },
  { icone: "painel", titulo: "Números sem expor ninguém", texto: "O painel mostra só grupos com 10 pessoas ou mais." },
  { icone: "empresas", titulo: "Desligou, perdeu o acesso", texto: "O acesso termina na hora, junto com os cupons não usados." },
] as const;

const EM_DESTAQUE = ["alimentacao", "mercado", "moda", "casa"];

export default function PaginaInicial() {
  return (
    <>
      <TopoPublico>
        <nav aria-label="Página inicial" className={estilos.menu}>
          <a href="#como-funciona">Como funciona</a>
          <a href="#categorias">Categorias</a>
          <a href="#para-empresas">Para empresas</a>
        </nav>
        <Link href="/entrar" className="botao">
          Entrar
        </Link>
      </TopoPublico>
      <main>
        <section className={estilos.abertura}>
          <h1>Descontos perto do trabalho, oferecidos pela sua empresa</h1>
          <p>O clube de benefícios em que a marca publica a oferta, o RH libera e você economiza.</p>
          <Link href="/entrar" className={`botao ${estilos.chamada}`}>
            Entrar no clube
          </Link>
        </section>

        <div className={estilos.pagina}>
          <section id="categorias" aria-labelledby="titulo-categorias">
            <h2 id="titulo-categorias" className={estilos.escondido}>
              Categorias
            </h2>
            <ul className={estilos.categorias}>
              {CATEGORIAS.filter(({ valor }) => valor !== "outros").map(({ valor, rotulo }) => (
                <li key={valor}>
                  <Icone nome={valor} tamanho={32} />
                  {rotulo}
                </li>
              ))}
            </ul>
            <ul className={estilos.fotos}>
              {CATEGORIAS.filter(({ valor }) => EM_DESTAQUE.includes(valor)).map(({ valor, rotulo }) => (
                <li key={valor}>
                  <Foto categoria={valor} sizes="(min-width: 48rem) 17rem, 50vw" prioridade />
                  <p>{rotulo}</p>
                </li>
              ))}
            </ul>
          </section>

          <section id="como-funciona" className={`cartao ${estilos.bloco}`}>
            <h2>Como funciona</h2>
            <ol className={estilos.passos}>
              {PASSOS.map(({ titulo, texto }) => (
                <li key={titulo}>
                  <h3>{titulo}</h3>
                  <p>{texto}</p>
                </li>
              ))}
            </ol>
          </section>

          <section id="para-empresas" className={estilos.empresas}>
            <h2>Para empresas</h2>
            <p>Um benefício a mais para a equipe, com pouco trabalho para o RH.</p>
            <ul>
              {PARA_EMPRESAS.map(({ icone, titulo, texto }) => (
                <li key={titulo}>
                  <Icone nome={icone} tamanho={32} />
                  <h3>{titulo}</h3>
                  <p>{texto}</p>
                </li>
              ))}
            </ul>
          </section>

          <p>
            Atende em uma loja parceira?{" "}
            <Link href="/loja" className="link">
              Valide um cupom
            </Link>
          </p>
          <p className={estilos.aviso}>Projeto em construção. Marcas, empresas e pessoas são fictícias.</p>
        </div>
      </main>
    </>
  );
}
