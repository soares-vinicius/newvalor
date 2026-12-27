"use client";

import { useEffect, useRef, useState } from "react";
import estilos from "./admin.module.css";

type Props = { rotulo: string; nome: string; aviso: string; campo: string; valor: string; enviando: boolean };

/** Botão de enviar em dois passos, para o que não tem volta fácil. Fica dentro de um formulário. */
export function BotaoComConfirmacao({ rotulo, nome, aviso, campo, valor, enviando }: Props) {
  const [perguntando, setPerguntando] = useState(false);
  const abrir = useRef<HTMLButtonElement>(null);
  const confirmar = useRef<HTMLButtonElement>(null);
  const jaAbriu = useRef(false);
  useEffect(() => {
    if (perguntando) confirmar.current?.focus();
    else if (jaAbriu.current) abrir.current?.focus();
    jaAbriu.current = perguntando;
  }, [perguntando]);

  if (!perguntando) {
    return (
      <button ref={abrir} type="button" className="botao-de-texto" aria-label={`${rotulo}: ${nome}`} onClick={() => setPerguntando(true)}>
        {rotulo}
      </button>
    );
  }
  return (
    <div className={estilos.pergunta}>
      <p id={`aviso-${valor}`}>{aviso}</p>
      <div className={estilos.acoes}>
        <button ref={confirmar} name={campo} value={valor} className="botao" disabled={enviando} aria-describedby={`aviso-${valor}`}>
          {enviando ? "Aguarde…" : `Sim, ${rotulo.toLowerCase()}`}
        </button>
        <button type="button" className="botao-de-texto" onClick={() => setPerguntando(false)}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
