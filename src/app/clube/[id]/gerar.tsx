"use client";

import { useActionState } from "react";
import { gerar } from "./acoes";
import estilos from "./condicoes.module.css";

export function BotaoDeCupom({ ofertaId }: { ofertaId: string }) {
  const [recusa, enviar, enviando] = useActionState(gerar, null);
  return (
    <form action={enviar}>
      <input type="hidden" name="ofertaId" value={ofertaId} />
      <button className={`botao ${estilos.acao}`} disabled={enviando}>
        {enviando ? "Aguarde…" : "Gerar cupom"}
      </button>
      <p className={estilos.prazo}>Depois de gerado, o cupom vale por até 24 horas.</p>
      <p role="status" className="erro">
        {recusa}
      </p>
    </form>
  );
}
