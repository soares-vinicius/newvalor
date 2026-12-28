import Link from "next/link";
import { SLOGAN } from "@/config/produto";
import { CATEGORIAS } from "@/ofertas/categorias";
import { Foto } from "./foto";
import { Icone, type NomeDoIcone } from "./icone";
import { Logo } from "./logo";
import { TopoPublico } from "./moldura";
import estilos from "./page.module.css";
import { Simulador } from "./simulador";

const PASSOS = [
  { titulo: "A marca publica", texto: "Cada promoção é conferida pela nossa equipe antes de ir ao ar." },
  { titulo: "O RH libera o acesso", texto: "A empresa envia a lista de quem participa." },
  { titulo: "O colaborador economiza", texto: "Ele ativa o cupom no celular e mostra o código na loja." },
];

const PARA_EMPRESAS = [
  { icone: "colaboradores", titulo: "Lista pronta em minutos", texto: "Importe a planilha ou cadastre uma pessoa por vez." },
  { icone: "painel", titulo: "Números sem expor ninguém", texto: "O painel mostra só grupos com 10 pessoas ou mais." },
  { icone: "empresas", titulo: "Desligou, perdeu o acesso", texto: "O acesso termina na hora, junto com os cupons não usados." },
] as const;

const PARA_MARCAS = [
  { icone: "promocoes", titulo: "Você define a promoção", texto: "Desconto, lojas, prazo e limite de cupons, no total e por pessoa." },
  { icone: "cupons", titulo: "Cada cupom vale uma vez", texto: "O caixa lê o QR code ou digita o código, sem instalar nada." },
  { icone: "lojas", titulo: "Pause quando quiser", texto: "Você cuida das lojas e das promoções em um painel próprio." },
] as const;

const PERGUNTAS = [
  {
    pergunta: "O RH vê o que cada pessoa compra?",
    resposta:
      "Não. O painel só mostra a economia em grupos de 10 pessoas ou mais. Do perfil, o RH vê o que a pessoa preencheu, e isso está nos termos que ela lê antes de aceitar.",
  },
  {
    pergunta: "Como a empresa cadastra a equipe?",
    resposta: "O RH importa uma planilha ou cadastra uma pessoa por vez. Cada colaborador entra com o próprio e-mail, sem criar senha.",
  },
  {
    pergunta: "O que acontece quando alguém é desligado?",
    resposta: "O acesso termina na mesma hora, e os cupons que a pessoa não usou são cancelados.",
  },
  {
    pergunta: "A loja precisa de algum equipamento?",
    resposta: "Só de um celular ou computador com internet. O caixa abre a página de validação e informa o código da loja.",
  },
  {
    pergunta: "É preciso baixar um aplicativo?",
    resposta: "Não. O site funciona no navegador do celular, e quem quiser pode colocar o ícone na tela inicial.",
  },
];

const EM_DESTAQUE = ["alimentacao", "mercado", "moda", "casa"];

export default function PaginaInicial() {
  return (
    <>
      <TopoPublico>
        <nav aria-label="Página inicial" className={estilos.menu}>
          <a href="#como-funciona">Como funciona</a>
          <a href="#para-empresas">Para empresas</a>
          <a href="#para-marcas">Para marcas</a>
          <a href="#simulador">Simulador</a>
          <a href="#perguntas">Perguntas</a>
        </nav>
        <Link href="/entrar" className="botao">
          Entrar
        </Link>
      </TopoPublico>
      <main>
        <section className={estilos.abertura}>
          <p className={estilos.selo}>{SLOGAN}</p>
          <h1>Benefícios que valorizam o time e conectam grandes marcas a quem trabalha</h1>
          <p>A marca publica a oferta, o RH libera o acesso e o colaborador economiza no dia a dia.</p>
          <div className={estilos.chamadas}>
            <a href="#para-empresas" className="botao">
              Quero para minha empresa
            </a>
            <a href="#para-marcas" className={`botao botao-secundario ${estilos.clara}`}>
              Sou uma marca parceira
            </a>
          </div>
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

          <Publico id="para-empresas" titulo="Para empresas" texto="Um benefício a mais para a equipe, com pouco trabalho para o RH." itens={PARA_EMPRESAS} />
          <Publico id="para-marcas" titulo="Para marcas parceiras" texto="Fale com quem trabalha perto das suas lojas, com regras que você controla." itens={PARA_MARCAS} />

          <section id="simulador">
            <h2>Quanto o time pode economizar?</h2>
            <p className={estilos.apoio}>Ajuste os valores à realidade da sua empresa.</p>
            <Simulador />
          </section>

          <section id="perguntas">
            <h2>Perguntas frequentes</h2>
            <div className={estilos.perguntas}>
              {PERGUNTAS.map(({ pergunta, resposta }) => (
                <details key={pergunta} className="cartao">
                  <summary>{pergunta}</summary>
                  <p>{resposta}</p>
                </details>
              ))}
            </div>
          </section>

          <section className={estilos.final}>
            <h2>{SLOGAN}</h2>
            <Link href="/entrar" className="botao">
              Entrar no clube
            </Link>
          </section>
        </div>
      </main>
      <footer className={estilos.rodape}>
        <div>
          <Logo sobreAzul />
          <p>
            Atende em uma loja parceira? <Link href="/loja">Valide um cupom</Link>
          </p>
          <p>
            <Link href="/termos">Como usamos seus dados</Link>
          </p>
          <p>Projeto em construção e em teste. Marcas, empresas e pessoas são fictícias.</p>
        </div>
      </footer>
    </>
  );
}

type PublicoProps = {
  id: string;
  titulo: string;
  texto: string;
  itens: readonly { icone: NomeDoIcone; titulo: string; texto: string }[];
};

function Publico({ id, titulo, texto, itens }: PublicoProps) {
  return (
    <section id={id} className={estilos.publico}>
      <h2>{titulo}</h2>
      <p>{texto}</p>
      <ul>
        {itens.map((item) => (
          <li key={item.titulo}>
            <Icone nome={item.icone} tamanho={32} />
            <h3>{item.titulo}</h3>
            <p>{item.texto}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
