"use client";

import { useActionState } from "react";
import type { FormaDeUso } from "@/ofertas/validar";
import { gerar } from "./acoes";
import estilos from "./condicoes.module.css";

export function BotaoDeCupom({ ofertaId, forma }: { ofertaId: string; forma: FormaDeUso }) {
  const [recusa, enviar, enviando] = useActionState(gerar, null);
  return (
    <form action={enviar}>
      <input type="hidden" name="ofertaId" value={ofertaId} />
      <button className={`botao ${estilos.acao}`} disabled={enviando}>
        {enviando ? "Aguarde…" : forma === "codigo" ? "Pegar código" : "Gerar cupom"}
      </button>
      <p className={estilos.prazo}>
        {forma === "codigo"
          ? "É um código da própria marca. Ele fica guardado em Meus cupons enquanto a promoção durar."
          : "Depois de gerado, o cupom vale por até 24 horas."}
      </p>
      <p role="status" className="erro">
        {recusa}
      </p>
    </form>
  );
}
