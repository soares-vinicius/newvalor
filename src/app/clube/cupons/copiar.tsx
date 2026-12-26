"use client";

import { useState } from "react";

export function CopiarCodigo({ codigo, titulo }: { codigo: string; titulo: string }) {
  const [aviso, setAviso] = useState("");
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(codigo);
      setAviso("Código copiado.");
    } catch {
      setAviso("Não deu para copiar. Mostre o código na tela.");
    }
  };
  return (
    <>
      <button type="button" className="botao" onClick={copiar} aria-label={`Copiar código: ${titulo}`}>
        Copiar código
      </button>
      <p role="status">{aviso}</p>
    </>
  );
}
