"use client";

import { useActionState } from "react";
import { BotaoComConfirmacao } from "../confirmar";
import { useAnunciar } from "./fila";
import { mudar, type EstadoDaMudanca } from "./todas/acoes";

/** Depois de conferida, a promoção sai desta lista; quem anuncia é a página. */
export function Conferencia({ ofertaId, titulo, suspensa }: { ofertaId: string; titulo: string; suspensa: boolean }) {
  const anunciar = useAnunciar();
  const [estado, enviar, enviando] = useActionState(async (anterior: EstadoDaMudanca, formulario: FormData) => {
    const novo = await mudar(anterior, formulario);
    if (novo && !novo.falhou) anunciar(`Promoção conferida: ${titulo}`);
    return novo;
  }, null);
  return (
    <form action={enviar}>
      <input type="hidden" name="ofertaId" value={ofertaId} />
      <BotaoComConfirmacao
        rotulo="Marcar como conferida"
        nome={titulo}
        aviso={`Confirme só depois de falar com a loja. ${suspensa ? "A promoção volta ao ar, e quem" : "Quem"} teve o cupom recusado pode pegar outro.`}
        campo="acao"
        valor="conferir"
        enviando={enviando}
      />
      <p role="status" className="erro">
        {estado?.falhou && estado.texto}
      </p>
    </form>
  );
}
