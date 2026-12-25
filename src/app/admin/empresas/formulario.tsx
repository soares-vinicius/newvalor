"use client";

import { useActionState } from "react";
import { Campos } from "@/app/campos";
import { cadastrar, reenviar, type EstadoDoCadastro } from "./acoes";
import estilos from "./empresas.module.css";

const INICIO: EstadoDoCadastro = { dados: { nome: "", cnpj: "", emailDoRh: "" }, erros: {} };

const CAMPOS = [
  { nome: "nome", rotulo: "Nome da empresa", tipo: "text" },
  { nome: "cnpj", rotulo: "CNPJ", tipo: "text" },
  { nome: "emailDoRh", rotulo: "E-mail do RH", tipo: "email" },
] as const;

export function FormularioDeEmpresa() {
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

export function BotaoDeConvite({ empresaId, nome }: { empresaId: string; nome: string }) {
  const [estado, enviar, enviando] = useActionState(reenviar, null);
  return (
    <form action={enviar} className={estilos.convite}>
      <input type="hidden" name="empresaId" value={empresaId} />
      <button className="botao-de-texto" disabled={enviando} aria-label={`Reenviar convite para ${nome}`}>
        Reenviar convite
      </button>
      <span role="status" className={estado?.falhou ? "erro" : undefined}>
        {estado?.texto}
      </span>
    </form>
  );
}
