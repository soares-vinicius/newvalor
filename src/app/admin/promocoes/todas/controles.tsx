"use client";

import { useActionState, useEffect, useRef } from "react";
import estilos from "../../admin.module.css";
import { BotaoComConfirmacao } from "../../confirmar";
import { mudar } from "./acoes";

type Props = { ofertaId: string; titulo: string; situacao: string; vencida: boolean };

export function ControlesDaPromocao({ ofertaId, titulo, situacao, vencida }: Props) {
  const [estado, enviar, enviando] = useActionState(mudar, null);
  const aviso = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (estado) aviso.current?.focus();
  }, [estado]);
  const pausada = situacao === "pausada";
  const rotulo = pausada ? "Retomar" : "Pausar";
  return (
    <form action={enviar}>
      <input type="hidden" name="ofertaId" value={ofertaId} />
      {!vencida && (pausada || situacao === "publicada") && (
        <div className={estilos.acoes}>
          <button
            name="acao"
            value={pausada ? "retomar" : "pausar"}
            className="botao-de-texto"
            disabled={enviando}
            aria-label={`${rotulo}: ${titulo}`}
          >
            {rotulo}
          </button>
          <BotaoComConfirmacao
            rotulo="Marcar como conferida"
            nome={titulo}
            aviso="Confirme só depois de falar com a loja. A data de hoje aparece para os funcionários."
            campo="acao"
            valor="conferir"
            enviando={enviando}
          />
          <BotaoComConfirmacao
            rotulo="Encerrar"
            nome={titulo}
            aviso="A promoção sai do ar e não volta. O Parceiro teria de criar outra."
            campo="acao"
            valor="encerrar"
            enviando={enviando}
          />
        </div>
      )}
      <p ref={aviso} role="status" tabIndex={-1} className={estado?.falhou ? "erro" : undefined}>
        {estado?.texto}
      </p>
    </form>
  );
}
