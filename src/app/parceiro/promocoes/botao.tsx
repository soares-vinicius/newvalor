"use client";

import { useActionState, useEffect, useRef } from "react";
import { mudarSituacao, type AcaoNaPromocao } from "./acoes";

const ROTULOS: Record<AcaoNaPromocao, string> = {
  pausar: "Pausar",
  retomar: "Retomar",
  descartar: "Desistir da mudança",
};

export function BotaoDaPromocao({ ofertaId, titulo, acao }: { ofertaId: string; titulo: string; acao: AcaoNaPromocao }) {
  const [estado, enviar, enviando] = useActionState(mudarSituacao, null);
  const botao = useRef<HTMLButtonElement>(null);
  // Desligado durante o envio, o botão perde o foco; aqui ele volta.
  useEffect(() => {
    if (estado) botao.current?.focus();
  }, [estado]);
  return (
    <form action={enviar}>
      <input type="hidden" name="ofertaId" value={ofertaId} />
      <input type="hidden" name="acao" value={acao} />
      <button ref={botao} className="botao-de-texto" disabled={enviando} aria-label={`${ROTULOS[acao]}: ${titulo}`}>
        {enviando ? "Aguarde…" : ROTULOS[acao]}
      </button>
      <p role="status" className={estado?.falhou ? "erro" : undefined}>
        {estado?.texto}
      </p>
    </form>
  );
}
