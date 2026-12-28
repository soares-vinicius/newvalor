"use client";

import { useRef, useState, type ReactNode } from "react";
import { ordenarPorDistancia, RAIO_KM, type Lugar } from "@/ofertas/distancia";
import { perguntar } from "./acoes";
import { Resposta } from "./resposta";
import estilos from "./perguntar.module.css";

const EXEMPLOS = [
  "O que vale perto de mim por até R$ 50?",
  "Onde almoçar em São Paulo?",
  "Quais são os maiores descontos?",
  "Quanto eu já economizei?",
];

type Ultima = { pessoa: string; pergunta: string; conteudo: ReactNode };
/** Só na memória desta aba, para a resposta continuar ao voltar de uma promoção. Recarregar a página apaga. */
let ultima: Ultima | undefined;

type Props = {
  /** Outra pessoa que entre na mesma aba não vê a resposta desta. */
  pessoa: string;
  tamanho: number;
};

export function Conversa({ pessoa, tamanho }: Props) {
  const anterior = ultima?.pessoa === pessoa ? ultima : undefined;
  const [feita, setFeita] = useState(anterior?.pergunta ?? "");
  const [conteudo, setConteudo] = useState<ReactNode>(anterior?.conteudo);
  const [espera, setEspera] = useState("");
  const campo = useRef<HTMLInputElement>(null);
  const regiao = useRef<HTMLElement>(null);

  const enviar = async (digitada: string) => {
    const pergunta = digitada.trim();
    if (espera) return;
    if (!pergunta) return campo.current?.focus();
    if (campo.current) campo.current.value = "";
    setFeita(pergunta);
    setConteudo(null);
    setEspera("Procurando…");
    let resposta: ReactNode;
    try {
      const retorno = await perguntar(pergunta, []);
      if (retorno.tipo !== "local") resposta = <Resposta resposta={retorno} />;
      else {
        setEspera("Procurando sua localização…");
        resposta = await responderPerto(pergunta, retorno.lugares);
      }
      ultima = { pessoa, pergunta, conteudo: resposta };
    } catch {
      resposta = <p>Não deu para responder agora. Confira a internet e tente de novo.</p>;
    }
    setConteudo(resposta);
    setEspera("");
    // Quem usa leitor de tela ouve o começo da resposta, e o teclado do celular sai da frente.
    regiao.current?.focus();
  };

  return (
    <>
      <form
        role="search"
        className={`formulario ${estilos.pergunta}`}
        onSubmit={(evento) => {
          evento.preventDefault();
          void enviar(campo.current?.value ?? "");
        }}
      >
        <input
          ref={campo}
          type="text"
          aria-label="Sua pergunta"
          placeholder="Escreva sua pergunta"
          enterKeyHint="send"
          autoComplete="off"
          maxLength={tamanho}
        />
        <button className="botao">Perguntar</button>
      </form>

      <ul aria-label="Exemplos de perguntas" className={estilos.exemplos}>
        {EXEMPLOS.map((exemplo) => (
          <li key={exemplo}>
            <button type="button" onClick={() => void enviar(exemplo)}>
              {exemplo}
            </button>
          </li>
        ))}
      </ul>

      <section ref={regiao} tabIndex={-1} aria-label="Resposta" aria-busy={espera !== ""} className={estilos.resposta}>
        {feita && <p className={estilos.feita}>{feita}</p>}
        <p role="status">{espera}</p>
        {conteudo}
      </section>
      <p className={estilos.privacidade}>
        As respostas vêm só das promoções e dos seus cupons. A pergunta não fica guardada, e sua localização não sai do aparelho: só
        enviamos os nomes das cidades próximas.
      </p>
    </>
  );
}

async function responderPerto(pergunta: string, lugares: Lugar[]): Promise<ReactNode> {
  const posicao = await localizar();
  if (typeof posicao === "string") return <p>{posicao} Ou diga a cidade, como “almoço em Santos”.</p>;
  const cidades = ordenarPorDistancia(posicao, lugares);
  const perto = cidades.filter(({ km }) => km <= RAIO_KM).map(({ cidade }) => cidade);
  if (perto.length > 0) {
    const retorno = await perguntar(pergunta, perto);
    if (retorno.tipo !== "local") return <Resposta resposta={retorno} />;
  }
  const maisProxima = cidades[0];
  if (!maisProxima) return <p>Não sabemos onde ficam as lojas. Diga a cidade, como “almoço em Santos”.</p>;
  return (
    <p>
      Nenhuma promoção a até {RAIO_KM} km de você. A cidade mais próxima com promoções é {maisProxima.cidade}, a cerca de{" "}
      {Math.round(maisProxima.km).toLocaleString("pt-BR")} km.
    </p>
  );
}

/** A posição ou o motivo de não ter conseguido. */
function localizar(): Promise<GeolocationCoordinates | string> {
  return new Promise((resolver) => {
    if (!navigator.geolocation) return resolver("Este navegador não informa a localização.");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolver(coords),
      (erro) =>
        resolver(
          erro.code === erro.PERMISSION_DENIED
            ? "Sem permissão para usar a localização. Libere nas configurações do navegador."
            : "Não deu para achar sua localização. Tente de novo.",
        ),
      { timeout: 10_000, maximumAge: 600_000 },
    );
  });
}
