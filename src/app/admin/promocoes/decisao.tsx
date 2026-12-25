"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { decidir } from "./acoes";
import estilos from "./promocoes.module.css";

type Props = { ofertaId: string; envio: number; titulo: string; vencida: boolean };

export function Decisao({ ofertaId, envio, titulo, vencida }: Props) {
  const [estado, enviar, enviando] = useActionState(decidir, null);
  const [devolvendo, setDevolvendo] = useState(false);
  const motivo = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (devolvendo) motivo.current?.focus();
  }, [devolvendo, estado]);

  return (
    <form action={enviar} className="formulario" noValidate>
      <input type="hidden" name="ofertaId" value={ofertaId} />
      <input type="hidden" name="envio" value={envio} />
      <input type="hidden" name="acao" value={devolvendo ? "devolver" : "aprovar"} />
      {vencida && <p className="erro">A validade já passou. Devolva para o Parceiro corrigir.</p>}
      {devolvendo ? (
        <>
          <div>
            <label htmlFor={`motivo-${ofertaId}`}>O que o Parceiro precisa corrigir?</label>
            <textarea
              ref={motivo}
              id={`motivo-${ofertaId}`}
              name="motivo"
              rows={3}
              maxLength={500}
              defaultValue={estado?.motivo}
              aria-invalid={!!estado?.erroNoMotivo}
              aria-describedby={estado?.erroNoMotivo ? `erro-${ofertaId}` : undefined}
            />
            {estado?.erroNoMotivo && (
              <p id={`erro-${ofertaId}`} className="erro">
                {estado.erroNoMotivo}
              </p>
            )}
          </div>
          <div className={estilos.botoes}>
            <button className="botao" disabled={enviando}>
              {enviando ? "Aguarde…" : "Devolver"}
            </button>
            <button type="button" className="botao-de-texto" onClick={() => setDevolvendo(false)}>
              Cancelar
            </button>
          </div>
        </>
      ) : (
        <div className={estilos.botoes}>
          {!vencida && (
            <button className="botao" disabled={enviando} aria-label={`Aprovar: ${titulo}`}>
              {enviando ? "Aguarde…" : "Aprovar"}
            </button>
          )}
          <button
            type="button"
            className="botao botao-secundario"
            aria-label={`Devolver: ${titulo}`}
            onClick={() => setDevolvendo(true)}
          >
            Devolver
          </button>
        </div>
      )}
      <p role="status" className="erro">
        {estado?.falha}
      </p>
    </form>
  );
}
