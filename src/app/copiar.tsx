"use client";

import { useState } from "react";
import estilos from "./copiar.module.css";

export function Copiar({ texto, rotulo, secundario }: { texto: string; rotulo: string; secundario?: boolean }) {
  const [aviso, setAviso] = useState("");
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setAviso("Copiado.");
    } catch {
      setAviso("Não deu para copiar. Selecione o texto e copie.");
    }
  };
  return (
    <span className={estilos.copiar}>
      <button type="button" className={secundario ? "botao botao-secundario" : "botao"} onClick={copiar}>
        {rotulo}
      </button>
      <span role="status">{aviso}</span>
    </span>
  );
}
