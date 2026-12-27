"use client";

import { useActionState, useEffect, useRef } from "react";
import { Campos } from "@/app/campos";
import { validar, type EstadoDoCaixa } from "./acoes";
import estilos from "./loja.module.css";

const INICIO: EstadoDoCaixa = { dados: { loja: "", cupom: "", compra: "" }, erros: {} };

const CAMPOS = [
  { nome: "loja", rotulo: "Código da loja" },
  { nome: "cupom", rotulo: "Código do cupom" },
  { nome: "compra", rotulo: "Valor da compra, em reais", teclado: "decimal" },
] as const;

export function Caixa() {
  const [{ dados, erros, aceito }, enviar, enviando] = useActionState(validar, INICIO);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (aceito) titulo.current?.focus();
  }, [aceito]);
  // O QR code do cupom abre esta tela com o código no fim do endereço. Ele sai de lá para não valer para o próximo cliente.
  const formulario = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const lerCupom = () => {
      const cupom = new URLSearchParams(window.location.hash.slice(1)).get("cupom");
      const campo = formulario.current?.elements.namedItem("cupom");
      if (!cupom || !(campo instanceof HTMLInputElement)) return;
      campo.value = cupom.slice(0, 20);
      window.history.replaceState(null, "", window.location.pathname);
    };
    lerCupom();
    window.addEventListener("hashchange", lerCupom);
    return () => window.removeEventListener("hashchange", lerCupom);
  }, []);
  return (
    <>
      <div role="status">
        {aceito && !enviando && (
          <div className={estilos.aceito}>
            <h2 ref={titulo} tabIndex={-1}>
              Cupom aceito
            </h2>
            <p>
              {aceito.titulo}, {aceito.desconto}% de desconto
            </p>
            <dl>
              <dt>Valor da compra</dt>
              <dd>{aceito.compra}</dd>
              <dt>Economia declarada</dt>
              <dd>{aceito.economia}</dd>
              <dt>Cobrar</dt>
              <dd className={estilos.cobrar}>{aceito.cobrar}</dd>
            </dl>
            <p className={estilos.nota}>A economia usa o valor digitado aqui. Ela não é conferida com a nota.</p>
          </div>
        )}
      </div>
      <form ref={formulario} action={enviar} className="formulario" noValidate>
        <Campos campos={CAMPOS} dados={dados} erros={erros} />
        <button className="botao" disabled={enviando}>
          {enviando ? "Aguarde…" : "Validar cupom"}
        </button>
      </form>
    </>
  );
}
