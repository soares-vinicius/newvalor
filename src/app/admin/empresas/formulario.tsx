"use client";

import { useActionState, useEffect, useRef } from "react";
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
  const formulario = useRef<HTMLFormElement>(null);

  // Depois de um erro, leva o foco ao primeiro campo que precisa de correção.
  useEffect(() => {
    formulario.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
  }, [estado]);

  return (
    <form ref={formulario} action={enviar} className="formulario" noValidate>
      {CAMPOS.map(({ nome, rotulo, tipo }) => {
        const erro = estado.erros[nome];
        return (
          <div key={nome}>
            <label htmlFor={nome}>{rotulo}</label>
            <input
              id={nome}
              name={nome}
              type={tipo}
              autoComplete="off"
              defaultValue={estado.dados[nome]}
              aria-invalid={!!erro}
              aria-describedby={erro ? `erro-${nome}` : undefined}
            />
            {erro && (
              <p id={`erro-${nome}`} className="erro">
                {erro}
              </p>
            )}
          </div>
        );
      })}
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
