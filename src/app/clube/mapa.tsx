"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import type { Filtro } from "@/ofertas/buscar";
import type { Posicao } from "@/ofertas/distancia";
import type { Forma } from "@/ofertas/malha";
import { montarMapa, type CidadeLocalizada, type Ponto } from "@/ofertas/mapa";
import { descreverVantagem } from "@/ofertas/vantagem";
import { endereco } from "./endereco";
import estilos from "./mapa.module.css";

type Props = { formas: Forma[]; cidades: CidadeLocalizada[]; filtro: Filtro; posicao?: Posicao };

/** Desenhado aqui mesmo, sem serviço de mapa: nenhum outro site fica sabendo por onde a pessoa anda. */
export function MapaDasOfertas({ formas, cidades, filtro, posicao }: Props) {
  const { area, escalaX, pontos, pessoa } = useMemo(() => montarMapa(cidades, posicao), [cidades, posicao]);
  const [tocada, setTocada] = useState("");
  const idDoTitulo = useId();
  // O filtro pode ter tirado do mapa a cidade tocada: volta para a mais próxima.
  const escolhido = pontos.find((ponto) => ponto.cidades.some(({ cidade }) => cidade === tocada)) ?? pontos[0]!;

  const maisPerto = pessoa && [...pontos].sort((a, b) => distancia(a, pessoa) - distancia(b, pessoa))[0]!;

  return (
    <section aria-labelledby={idDoTitulo} className={estilos.mapa}>
      <h2 id={idDoTitulo}>Mapa das promoções</h2>
      <div className={estilos.desenho}>
        <svg viewBox={`${area.x} ${area.y} ${area.largura} ${area.altura}`} aria-hidden="true">
          <g transform={`scale(${escalaX} 1)`}>
            {formas.map(({ caminho, destaque }, posicaoNaLista) => (
              <path key={posicaoNaLista} d={caminho} className={destaque ? estilos.comPromocao : undefined} />
            ))}
          </g>
        </svg>
        {pessoa && (
          <span
            // O texto vai para o lado oposto ao do ponto mais próximo, para não cobrir o nome da cidade.
            className={`${estilos.pessoa} ${pessoa.x < maisPerto!.x ? estilos.textoAEsquerda : ""}`}
            style={lugar(pessoa)}
          >
            <span>Você</span>
          </span>
        )}
        <ul>
          {pontos.map((ponto) => (
            <li key={ponto.cidades[0]!.cidade} style={lugar(ponto)}>
              <button
                type="button"
                aria-pressed={ponto === escolhido}
                aria-label={`${nomeDoPonto(ponto)}: ${promocoes(ponto.total)}`}
                onClick={() => setTocada(ponto.cidades[0]!.cidade)}
              >
                <span className={estilos.total}>{ponto.total}</span>
                <span className={estilos.nome}>{nomeDoPonto(ponto)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className={estilos.escolhido} role="status">
        {escolhido.cidades.map(({ cidade, numeros, ofertas }) => (
          <div key={cidade}>
            <h3>{cidade}</h3>
            <ul>
              {ofertas.map((oferta) => (
                <li key={oferta.id}>
                  <Link href={`/clube/${oferta.id}`}>{oferta.titulo}</Link>
                  <span>
                    {oferta.marca}, {descreverVantagem(oferta)}
                  </span>
                </li>
              ))}
            </ul>
            {numeros.length > ofertas.length && (
              <Link href={endereco({ ...filtro, perto: undefined, cidade })} className="link">
                Ver as {promocoes(numeros.length)} em {cidade}
              </Link>
            )}
          </div>
        ))}
      </div>
      <p className={estilos.nota}>
        O número é o total de promoções. Cada ponto fica no centro da cidade, não no endereço da loja. Limites: IBGE.
      </p>
    </section>
  );
}

const distancia = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const lugar = ({ x, y }: { x: number; y: number }) => ({ left: `${x * 100}%`, top: `${y * 100}%` });

function nomeDoPonto({ cidades }: Ponto): string {
  const [primeira, ...outras] = cidades;
  return outras.length > 0 ? `${primeira!.cidade} e mais ${outras.length}` : primeira!.cidade;
}

function promocoes(total: number): string {
  return total === 1 ? "1 promoção" : `${total.toLocaleString("pt-BR")} promoções`;
}
