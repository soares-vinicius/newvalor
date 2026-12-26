"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

const Anunciar = createContext<(texto: string) => void>(() => {});
export const useAnunciar = () => useContext(Anunciar);

/** A promoção decidida some da lista. O aviso e o foco ficam aqui, para quem usa teclado ou leitor de tela não se perder. */
export function Fila({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState("");
  const mensagem = useRef<HTMLParagraphElement>(null);
  const anunciar = useCallback((texto: string) => {
    setAviso(texto);
    mensagem.current?.focus();
  }, []);
  return (
    <Anunciar value={anunciar}>
      <p ref={mensagem} role="status" tabIndex={-1}>
        {aviso}
      </p>
      {children}
    </Anunciar>
  );
}
