"use client";

import { useEffect, useRef } from "react";

export type Campo<Nome extends string> = {
  nome: Nome;
  rotulo: string;
  /** "longo" aceita várias linhas. */
  tipo?: "text" | "email" | "date" | "longo";
  teclado?: "numeric" | "decimal";
  /** Com opções, o campo vira uma lista de escolha. */
  opcoes?: readonly { valor: string; rotulo: string }[];
  /** Explicação curta, abaixo do rótulo. */
  ajuda?: string;
  /** Máximo de letras. */
  maximo?: number;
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
      {campos.map(({ nome, rotulo, tipo = "text", teclado, opcoes, ajuda, maximo }) => {
        const erro = erros[nome];
        const comuns = {
          id: nome,
          name: nome,
          defaultValue: dados[nome],
          "aria-invalid": !!erro,
          "aria-describedby": [ajuda && `ajuda-${nome}`, erro && `erro-${nome}`].filter(Boolean).join(" ") || undefined,
        };
        return (
          <div key={nome}>
            <label htmlFor={nome}>{rotulo}</label>
            {ajuda && (
              <p id={`ajuda-${nome}`} className="ajuda">
                {ajuda}
              </p>
            )}
            {opcoes ? (
              <select {...comuns}>
                <option value="">Escolha</option>
                {opcoes.map(({ valor, rotulo: texto }) => (
                  <option key={valor} value={valor}>
                    {texto}
                  </option>
                ))}
              </select>
            ) : tipo === "longo" ? (
              <textarea {...comuns} rows={4} maxLength={maximo} />
            ) : (
              <input {...comuns} type={tipo} inputMode={teclado} maxLength={maximo} autoComplete="off" />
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
