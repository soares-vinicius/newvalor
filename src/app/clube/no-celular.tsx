"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { NOME_PRODUTO } from "@/config/produto";
import { avisosLigados, desligarAvisos, ligarAvisos } from "./avisos";
import estilos from "./no-celular.module.css";

type OfertaDeInstalar = Event & { prompt(): Promise<{ outcome: "accepted" | "dismissed" }> };
declare global {
  interface Window {
    /** Guardada pelo script de src/app/layout.tsx. */
    ofertaDeInstalar?: OfertaDeInstalar;
  }
}

const DISPENSOU = "instalar-dispensado";
let instalou = false;

const noIphone = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

type Instalacao = "pronta" | "oferecer" | "iphone" | "menu" | "nada";
function lerInstalacao(): Instalacao {
  if (instalou || matchMedia("(display-mode: standalone)").matches) return "pronta";
  if (window.ofertaDeInstalar) return "oferecer";
  if (noIphone()) return "iphone";
  return /Android/.test(navigator.userAgent) ? "menu" : "nada";
}
function lerDispensa(): boolean {
  try {
    return localStorage.getItem(DISPENSOU) !== null;
  } catch {
    return false; // navegador sem armazenamento
  }
}
function acompanhar(mudou: () => void) {
  const aoInstalar = () => {
    instalou = true;
    mudou();
  };
  addEventListener("instalacao", mudou);
  addEventListener("appinstalled", aoInstalar);
  return () => {
    removeEventListener("instalacao", mudou);
    removeEventListener("appinstalled", aoInstalar);
  };
}

/** "dispensavel" é o convite da página inicial: só aparece quando dá para instalar, e a pessoa pode fechar de vez. */
export function Instalar({ dispensavel = false }: { dispensavel?: boolean }) {
  const instalacao = useSyncExternalStore(acompanhar, lerInstalacao, () => "nada" as const);
  const dispensou = useSyncExternalStore(acompanhar, lerDispensa, () => true);
  if (instalacao === "nada" || instalacao === "pronta") return null;
  if (dispensavel && (dispensou || instalacao === "menu")) return null;

  const instalar = async () => {
    const oferta = window.ofertaDeInstalar;
    window.ofertaDeInstalar = undefined; // o navegador só deixa usar uma vez
    if ((await oferta?.prompt())?.outcome === "accepted") instalou = true;
    dispatchEvent(new Event("instalacao"));
  };
  const dispensar = () => {
    try {
      localStorage.setItem(DISPENSOU, "1");
    } catch {} // sem armazenamento, o convite volta na próxima visita
    dispatchEvent(new Event("instalacao"));
  };

  return (
    <div className={`cartao ${estilos.convite}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- ícone pequeno e fixo */}
      <img src="/icones/nexo-icone-192.png" alt="" width={48} height={48} />
      <div>
        <p className={estilos.titulo}>{NOME_PRODUTO} na tela inicial</p>
        <p>
          {instalacao === "oferecer" && "Abra com um toque, como um aplicativo. Não ocupa quase nada do celular."}
          {instalacao === "iphone" && "No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”."}
          {instalacao === "menu" && "Abra o menu do navegador e toque em “Adicionar à tela inicial” ou “Instalar”."}
        </p>
      </div>
      {(instalacao === "oferecer" || dispensavel) && (
        <div className={estilos.acoes}>
          {instalacao === "oferecer" && (
            <button className="botao" onClick={instalar}>
              Instalar
            </button>
          )}
          {dispensavel && (
            <button className="botao-de-texto" onClick={dispensar}>
              Agora não
            </button>
          )}
        </div>
      )}
    </div>
  );
}

type Avisos = "lendo" | "desligados" | "ligados" | "bloqueados" | "sem-suporte" | "instalar-antes";

async function lerAvisos(): Promise<Avisos> {
  if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) {
    return noIphone() ? "instalar-antes" : "sem-suporte";
  }
  if (Notification.permission === "denied") return "bloqueados";
  const assinatura = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  return assinatura && (await avisosLigados(assinatura.endpoint)) ? "ligados" : "desligados";
}

async function assinar(chave: string): Promise<string> {
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  // Uma assinatura antiga pode ser de outra pessoa que usou este aparelho, ou de uma chave que mudou.
  await (await pushManager.getSubscription())?.unsubscribe();
  return (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave })).endpoint;
}

const EXPLICACOES: Partial<Record<Avisos, string>> = {
  ligados: "Os avisos estão ligados neste aparelho.",
  bloqueados: "Os avisos estão bloqueados neste navegador. Libere as notificações nas configurações do site e abra esta página de novo.",
  "sem-suporte": "Este navegador não recebe avisos. No Android, use o Chrome.",
  "instalar-antes": "No iPhone, os avisos só funcionam depois de instalar o ícone na tela inicial e abrir por ele.",
};

export function AvisosNoCelular({ chave }: { chave: string }) {
  const [estado, mudar] = useState<Avisos>("lendo");
  const [ocupado, ocupar] = useState(false);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    lerAvisos().then(mudar, () => mudar("desligados"));
  }, []);

  const executar = async (acao: () => Promise<Avisos>) => {
    ocupar(true);
    setFalhou(false);
    try {
      mudar(await acao());
    } catch (erro) {
      unstable_rethrow(erro); // sessão vencida: segue para a entrada
      setFalhou(true);
    } finally {
      ocupar(false);
    }
  };

  const ligar = () =>
    executar(async () => {
      // Primeiro a permissão: o iPhone só pergunta logo depois do toque.
      const permissao = await Notification.requestPermission();
      if (permissao !== "granted") return permissao === "denied" ? "bloqueados" : "desligados";
      if (!(await ligarAvisos(await assinar(chave)))) throw new Error("o aviso de confirmação não saiu");
      return "ligados";
    });

  const desligar = () =>
    executar(async () => {
      const assinatura = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
      if (assinatura) {
        await desligarAvisos(assinatura.endpoint);
        await assinatura.unsubscribe();
      }
      return "desligados";
    });

  return (
    <div className={estilos.avisos}>
      <p role="status">{falhou ? "Não deu certo. Confira a conexão e tente de novo." : EXPLICACOES[estado]}</p>
      {estado === "desligados" && (
        <button className="botao" onClick={ligar} disabled={ocupado}>
          {ocupado ? "Ligando…" : "Ligar avisos neste aparelho"}
        </button>
      )}
      {estado === "ligados" && (
        <button className="botao botao-secundario" onClick={desligar} disabled={ocupado}>
          {ocupado ? "Desligando…" : "Desligar avisos"}
        </button>
      )}
    </div>
  );
}
