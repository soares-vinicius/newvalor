"use client";

import { useActionState, useEffect, useRef } from "react";
import { pausarOuRetomar } from "./acoes";

export function BotaoDePausa({ ofertaId, titulo, pausada }: { ofertaId: string; titulo: string; pausada: boolean }) {
  const [estado, enviar, enviando] = useActionState(pausarOuRetomar, null);
  const botao = useRef<HTMLButtonElement>(null);
  // Desligado durante o envio, o botão perde o foco; aqui ele volta.
  useEffect(() => {
    if (estado) botao.current?.focus();
  }, [estado]);
  const rotulo = pausada ? "Retomar" : "Pausar";
  return (
    <form action={enviar}>
      <input type="hidden" name="ofertaId" value={ofertaId} />
      <input type="hidden" name="acao" value={pausada ? "retomar" : "pausar"} />
      <button ref={botao} className="botao-de-texto" disabled={enviando} aria-label={`${rotulo}: ${titulo}`}>
        {enviando ? "Aguarde…" : rotulo}
      </button>
      <p role="status" className={estado?.falhou ? "erro" : undefined}>
        {estado?.texto}
      </p>
    </form>
  );
}
