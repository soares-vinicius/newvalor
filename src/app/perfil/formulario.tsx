"use client";

import { useActionState } from "react";
import { Campos } from "@/app/campos";
import { ESTADOS, type DadosDoPerfil } from "@/perfil/validar";
import { salvar } from "./acoes";

const CAMPOS = [
  { nome: "nome", rotulo: "Nome", preenchimento: "name" },
  { nome: "telefone", rotulo: "Telefone com DDD", tipo: "tel", preenchimento: "tel-national" },
  { nome: "cep", rotulo: "CEP", teclado: "numeric", preenchimento: "postal-code" },
  { nome: "rua", rotulo: "Rua ou avenida", preenchimento: "address-line1" },
  { nome: "numero", rotulo: "Número" },
  { nome: "complemento", rotulo: "Complemento", preenchimento: "address-line2" },
  { nome: "bairro", rotulo: "Bairro", preenchimento: "address-level3" },
  { nome: "cidade", rotulo: "Cidade", preenchimento: "address-level2" },
  {
    nome: "uf",
    rotulo: "Estado",
    preenchimento: "address-level1",
    opcoes: ESTADOS.map((uf) => ({ valor: uf, rotulo: uf })),
  },
] as const;

export function FormularioDosDados({ dados }: { dados: DadosDoPerfil }) {
  const [estado, enviar, enviando] = useActionState(salvar, { dados, erros: {} });
  return (
    <form action={enviar} className="formulario" noValidate>
      <Campos campos={CAMPOS} dados={estado.dados} erros={estado.erros} />
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Salvar dados"}
      </button>
      <p role="status">{estado.aviso}</p>
    </form>
  );
}
