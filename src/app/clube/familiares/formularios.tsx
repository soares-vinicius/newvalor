"use client";

import { useActionState } from "react";
import { Campos } from "@/app/campos";
import { convidar, remover } from "./acoes";

const CAMPOS = [
  {
    nome: "apelido",
    rotulo: "Nome da pessoa",
    ajuda: "Só você vê. Serve para reconhecer o convite na sua lista.",
    maximo: 40,
  },
] as const;

export function Convidar() {
  const [{ dados, erros, aviso }, enviar, enviando] = useActionState(convidar, { dados: { apelido: "" }, erros: {} });
  return (
    <form action={enviar} className="formulario" noValidate>
      <Campos campos={CAMPOS} dados={dados} erros={erros} />
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Criar convite"}
      </button>
      <p role="status">{aviso}</p>
    </form>
  );
}

export function Remover({ id, apelido, entrou }: { id: string; apelido: string; entrou: boolean }) {
  const [erro, enviar, enviando] = useActionState(remover.bind(null, id), "");
  return (
    <details>
      <summary aria-label={`${entrou ? "Remover" : "Cancelar convite"}: ${apelido}`}>{entrou ? "Remover" : "Cancelar convite"}</summary>
      <form action={enviar} className="formulario">
        <label>
          <input type="checkbox" name="certeza" value="sim" required />{" "}
          {entrou ? "Entendi que o acesso e os cupons não usados acabam agora" : "Entendi que o endereço deixa de valer"}
        </label>
        <button className="botao botao-secundario" disabled={enviando}>
          {enviando ? "Aguarde…" : entrou ? "Remover agora" : "Cancelar agora"}
        </button>
        <p role="status" className="erro">
          {erro}
        </p>
      </form>
    </details>
  );
}
