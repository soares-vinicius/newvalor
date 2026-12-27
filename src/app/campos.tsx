"use client";

import { useEffect, useRef } from "react";

export type Campo<Nome extends string> = {
  nome: Nome;
  rotulo: string;
  tipo?: "text" | "email" | "date";
  teclado?: "numeric" | "decimal";
  /** O que o navegador pode sugerir. Só em campo sobre a própria pessoa. */
  preenchimento?: "name";
  /** Com opções, o campo vira uma lista de escolha. */
  opcoes?: readonly { valor: string; rotulo: string }[];
};

type Props<Nome extends string> = {
  campos: readonly Campo<Nome>[];
  dados: Record<Nome, string>;
  erros: Partial<Record<Nome, string>>;
};

/** Campos com rótulo e erro ligados. Depois de um erro, leva o foco ao primeiro que precisa de correção. */
export function Campos<Nome extends string>({ campos, dados, erros }: Props<Nome>) {
  const grupo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    grupo.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [erros]);

  return (
    <div ref={grupo}>
      {campos.map(({ nome, rotulo, tipo = "text", teclado, preenchimento = "off", opcoes }) => {
        const erro = erros[nome];
        const comuns = {
          id: nome,
          name: nome,
          defaultValue: dados[nome],
          "aria-invalid": !!erro,
          "aria-describedby": erro ? `erro-${nome}` : undefined,
        };
        return (
          <div key={nome}>
            <label htmlFor={nome}>{rotulo}</label>
            {opcoes ? (
              <select {...comuns}>
                <option value="">Escolha</option>
                {opcoes.map(({ valor, rotulo: texto }) => (
                  <option key={valor} value={valor}>
                    {texto}
                  </option>
                ))}
              </select>
            ) : (
              <input {...comuns} type={tipo} inputMode={teclado} autoComplete={preenchimento} />
            )}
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
