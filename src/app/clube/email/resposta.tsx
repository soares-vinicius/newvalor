"use client";

import { useActionState, useEffect, useRef } from "react";
import { responder } from "./acoes";

export function Resposta({ novo }: { novo: string }) {
  const [falha, enviar, enviando] = useActionState(responder, null);
  const aviso = useRef<HTMLParagraphElement>(null);
  // Desligados durante o envio, os botões perdem o foco.
  useEffect(() => {
    if (falha) aviso.current?.focus();
  }, [falha]);
  return (
    <form action={enviar} className="formulario">
      <input type="hidden" name="novo" value={novo} />
      <button name="resposta" value="confirmar" className="botao" disabled={enviando}>
        Confirmar e sair
      </button>
      <button name="resposta" value="recusar" className="botao botao-secundario" disabled={enviando}>
        Manter o e-mail atual
      </button>
      <p ref={aviso} role="alert" tabIndex={-1}>
        {falha?.texto}
      </p>
    </form>
  );
}
