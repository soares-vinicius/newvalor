"use client";

export function Imprimir() {
  return (
    <button className="botao" onClick={() => window.print()}>
      Imprimir ou salvar em PDF
    </button>
  );
}
