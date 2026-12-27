"use client";

import { useActionState } from "react";
import { Campos } from "@/app/campos";
import { salvar } from "./acoes";

const CAMPOS = [{ nome: "nome", rotulo: "Seu nome (opcional)", preenchimento: "name" }] as const;

export function FormularioDoPerfil({ nome }: { nome: string }) {
  const [estado, enviar, enviando] = useActionState(salvar, { dados: { nome }, erros: {} });
  return (
    <form action={enviar} className="formulario" noValidate>
      <Campos campos={CAMPOS} dados={estado.dados} erros={estado.erros} />
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Salvar"}
      </button>
      <p role="status">{estado.aviso}</p>
    </form>
  );
}
