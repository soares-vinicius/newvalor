"use client";

import { useActionState } from "react";
import { responder } from "./acoes";

export function Resposta({ novo }: { novo: string }) {
  const [falha, enviar, enviando] = useActionState(responder, null);
  return (
    <form action={enviar} className="formulario">
      <input type="hidden" name="novo" value={novo} />
      <button name="resposta" value="confirmar" className="botao" disabled={enviando}>
        Confirmar e sair
      </button>
      <button name="resposta" value="recusar" className="botao botao-secundario" disabled={enviando}>
        Manter o e-mail atual
      </button>
      <p role="alert">{falha}</p>
    </form>
  );
}
