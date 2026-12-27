"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import type { Filtro } from "@/ofertas/buscar";
import { ordenarPorDistancia, RAIO_KM, type Lugar } from "@/ofertas/distancia";
import { Icone } from "../icone";
import estilos from "./clube.module.css";
import { endereco } from "./endereco";

type Props = { lugares: Lugar[]; filtro: Filtro };

/** Compara a posição com as cidades aqui no aparelho. Para o servidor vão só os nomes das cidades próximas. */
export function ProximoAMim({ lugares, filtro }: Props) {
  const ativo = Boolean(filtro.perto);
  const router = useRouter();
  const [aviso, setAviso] = useState<ReactNode>("");
  const [localizando, setLocalizando] = useState(false);
  const [abrindo, abrir] = useTransition();
  const ocupado = localizando || abrindo;

  const terminar = (resultado: ReactNode) => {
    setLocalizando(false);
    setAviso(resultado);
  };

  const filtrar = ({ coords }: GeolocationPosition) => {
    const cidades = ordenarPorDistancia(coords, lugares);
    const perto = cidades.filter(({ km }) => km <= RAIO_KM).map(({ cidade }) => cidade);
    const maisProxima = cidades[0];
    if (perto.length > 0) {
      terminar("");
      abrir(() => router.push(endereco({ ...filtro, cidade: undefined, ordem: undefined, perto })));
    } else if (maisProxima) {
      terminar(
        <>
          Nenhuma promoção a até {RAIO_KM} km. A mais próxima fica a cerca de{" "}
          {Math.round(maisProxima.km).toLocaleString("pt-BR")} km:{" "}
          <Link href={endereco({ cidade: maisProxima.cidade })} className="link" onClick={() => setAviso("")}>
            ver em {maisProxima.cidade}
          </Link>
        </>,
      );
    } else {
      terminar("Não sabemos onde ficam as lojas destas promoções. Escolha a cidade na lista.");
    }
  };

  const alternar = () => {
    if (ocupado) return;
    setAviso("");
    if (ativo) return abrir(() => router.push(endereco({ ...filtro, perto: undefined })));
    if (!navigator.geolocation) return setAviso("Este navegador não informa a localização. Escolha a cidade na lista.");
    setLocalizando(true);
    navigator.geolocation.getCurrentPosition(
      filtrar,
      (erro) =>
        terminar(
          erro.code === erro.PERMISSION_DENIED
            ? "Sem permissão para usar a localização. Libere nas configurações do navegador ou escolha a cidade na lista."
            : "Não deu para achar sua localização. Tente de novo ou escolha a cidade na lista.",
        ),
      { timeout: 10_000, maximumAge: 600_000 },
    );
  };

  return (
    <div className={estilos.proximo}>
      <button
        type="button"
        className="botao botao-secundario"
        aria-pressed={ativo}
        aria-describedby="sobre-a-localizacao"
        onClick={alternar}
      >
        <Icone nome="local" />
        Próximo a mim
      </button>
      <p id="sobre-a-localizacao">
        Cidades a até {RAIO_KM} km. Sua localização fica no aparelho: só enviamos os nomes dessas cidades.
      </p>
      <p role="status">{localizando ? "Procurando sua localização…" : aviso}</p>
    </div>
  );
}
