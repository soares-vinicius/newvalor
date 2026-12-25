"use client";

import { useActionState } from "react";
import { Campos } from "@/app/campos";
import { agir, cadastrar, type EstadoDoCadastro } from "./acoes";
import estilos from "./marcas.module.css";

const INICIO: EstadoDoCadastro = { dados: { nome: "", emailDoParceiro: "" }, erros: {} };

const CAMPOS = [
  { nome: "nome", rotulo: "Nome da marca" },
  { nome: "emailDoParceiro", rotulo: "E-mail do Parceiro", tipo: "email" },
] as const;

export function FormularioDeMarca() {
  const [estado, enviar, enviando] = useActionState(cadastrar, INICIO);
  return (
    <form action={enviar} className="formulario" noValidate>
      <Campos campos={CAMPOS} dados={estado.dados} erros={estado.erros} />
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Cadastrar e convidar"}
      </button>
      <p role="status">{estado.aviso}</p>
    </form>
  );
}

export function AcoesDaMarca({ marcaId, nome, ativa }: { marcaId: string; nome: string; ativa: boolean }) {
  const [estado, enviar, enviando] = useActionState(agir, null);
  const botao = (acao: string, rotulo: string) => (
    <button name="acao" value={acao} className="botao-de-texto" disabled={enviando} aria-label={`${rotulo}: ${nome}`}>
      {rotulo}
    </button>
  );
  return (
    <form action={enviar} className={estilos.convite}>
      <input type="hidden" name="marcaId" value={marcaId} />
      {ativa && botao("convite", "Reenviar convite")}
      {ativa ? botao("inativar", "Inativar") : botao("reativar", "Reativar")}
      <span role="status" className={estado?.falhou ? "erro" : undefined}>
        {estado?.texto}
      </span>
    </form>
  );
}
