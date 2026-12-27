"use client";

import { useActionState } from "react";
import { Campos } from "@/app/campos";
import { salvarCpf } from "./acoes";

const VAZIO = { cpf: "" };

export function FormularioDoCpf({ final }: { final: string | null }) {
  const [estado, enviar, enviando] = useActionState(salvarCpf, { erros: {} });
  const campos = [{ nome: "cpf", rotulo: final ? "Trocar por outro CPF" : "CPF", teclado: "numeric" }] as const;
  return (
    <form action={enviar} className="formulario" noValidate>
      {final && (
        <p>
          CPF guardado: <strong>•••.•••.•••-{final}</strong>
        </p>
      )}
      <Campos campos={campos} dados={VAZIO} erros={estado.erros} />
      <button className="botao" name="acao" value="salvar" disabled={enviando}>
        {enviando ? "Aguarde…" : "Salvar CPF"}
      </button>
      {final && (
        <button className="botao-de-texto" name="acao" value="apagar" disabled={enviando}>
          Apagar CPF
        </button>
      )}
      <p role="status">{estado.aviso}</p>
    </form>
  );
}
