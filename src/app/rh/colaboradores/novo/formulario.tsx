"use client";

import { useActionState } from "react";
import { Campos } from "@/app/campos";
import { cadastrar, type EstadoDaPessoa } from "./acoes";

const INICIO: EstadoDaPessoa = { dados: { email: "", cpf: "", matricula: "" }, erros: {} };

const CAMPOS = [
  { nome: "email", rotulo: "E-mail", tipo: "email", ajuda: "Se a pessoa não tem e-mail da empresa, deixe em branco. Ela entra pelo convite." },
  { nome: "cpf", rotulo: "CPF", teclado: "numeric" },
  { nome: "matricula", rotulo: "Matrícula (opcional)", ajuda: "O número da pessoa na empresa. Para trocar, cadastre de novo com o mesmo CPF." },
] as const;

export function FormularioDePessoa() {
  const [estado, enviar, enviando] = useActionState(cadastrar, INICIO);
  return (
    <form action={enviar} className="formulario" noValidate>
      <Campos campos={CAMPOS} dados={estado.dados} erros={estado.erros} />
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Cadastrar pessoa"}
      </button>
      <p role="status">{estado.aviso}</p>
    </form>
  );
}
