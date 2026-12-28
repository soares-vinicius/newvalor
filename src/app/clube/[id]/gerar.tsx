"use client";

import { useActionState } from "react";
import type { FormaDeUso } from "@/ofertas/validar";
import { gerar } from "./acoes";
import estilos from "./condicoes.module.css";

type Props = { ofertaId: string; forma: FormaDeUso; rotulo?: string };

export function BotaoDeCupom({ ofertaId, forma, rotulo = "Gerar cupom" }: Props) {
  const [recusa, enviar, enviando] = useActionState(gerar, null);
  return (
    <form action={enviar}>
      <input type="hidden" name="ofertaId" value={ofertaId} />
      <button className={`botao ${estilos.acao}`} disabled={enviando}>
        {enviando ? "Aguarde…" : forma === "codigo" ? "Pegar código" : rotulo}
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
