"use client";

import { useActionState } from "react";
import { Campos } from "@/app/campos";
import type { DadosDoPedido } from "@/pedidos/pedidos";
import { pedir } from "./acoes";

const CAMPOS = [
  { nome: "nome", rotulo: "Nome da loja", maximo: 120 },
  { nome: "cidade", rotulo: "Cidade", maximo: 120 },
] as const;

export function FormularioDePedido({ inicio }: { inicio: DadosDoPedido }) {
  const [{ dados, erros, aviso }, enviar, enviando] = useActionState(pedir, { dados: inicio, erros: {} });
  return (
    <form action={enviar} className="formulario" noValidate>
      <Campos campos={CAMPOS} dados={dados} erros={erros} />
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Quero esta loja aqui"}
      </button>
      <p role="status">{aviso}</p>
    </form>
  );
}
