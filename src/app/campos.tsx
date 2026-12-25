"use client";

import { useEffect, useRef } from "react";

export type Campo<Nome extends string> = { nome: Nome; rotulo: string; tipo?: "text" | "email"; teclado?: "numeric" };

type Props<Nome extends string> = {
  campos: readonly Campo<Nome>[];
  dados: Record<Nome, string>;
  erros: Partial<Record<Nome, string>>;
};

/** Campos com rótulo e erro ligados. Depois de um erro, leva o foco ao primeiro que precisa de correção. */
export function Campos<Nome extends string>({ campos, dados, erros }: Props<Nome>) {
  const grupo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    grupo.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
  }, [erros]);

  return (
    <div ref={grupo}>
      {campos.map(({ nome, rotulo, tipo = "text", teclado }) => {
        const erro = erros[nome];
        return (
          <div key={nome}>
            <label htmlFor={nome}>{rotulo}</label>
            <input
              id={nome}
              name={nome}
              type={tipo}
              inputMode={teclado}
              autoComplete="off"
              defaultValue={dados[nome]}
              aria-invalid={!!erro}
              aria-describedby={erro ? `erro-${nome}` : undefined}
            />
            {erro && (
              <p id={`erro-${nome}`} className="erro">
                {erro}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
