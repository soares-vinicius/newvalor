"use client";

import { useActionState, useEffect, useRef } from "react";
import { trocarEmail, type EstadoDoEmail } from "./acoes";

const INICIO: EstadoDoEmail = { etapa: "pedir", email: "" };

export function FormularioDoEmail() {
  const [estado, enviar, enviando] = useActionState(trocarEmail, INICIO);
  const primeiro = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (estado !== INICIO) primeiro.current?.focus();
  }, [estado]);
  const mensagem = estado.erro ?? estado.aviso;
  const doCampo = {
    ref: primeiro,
    "aria-invalid": !!estado.erro,
    "aria-describedby": mensagem ? "mensagem-do-email" : undefined,
  };
  const doCodigo = { inputMode: "numeric", autoComplete: "one-time-code", maxLength: 7 } as const;

  return (
    <form action={enviar} className="formulario" noValidate>
      {estado.etapa === "pedir" ? (
        <div>
          <label htmlFor="email">E-mail novo</label>
          <input key="email" id="email" name="email" type="email" autoComplete="email" defaultValue={estado.email} {...doCampo} />
        </div>
      ) : (
        <div>
          <input type="hidden" name="email" value={estado.email} />
          <label htmlFor="codigoAtual">Código enviado ao e-mail atual</label>
          <input key="codigoAtual" id="codigoAtual" name="codigoAtual" {...doCodigo} {...doCampo} />
          <label htmlFor="codigoNovo">
            Código enviado a {estado.email}
          </label>
          <input id="codigoNovo" name="codigoNovo" {...doCodigo} />
        </div>
      )}
      <p id="mensagem-do-email" role="status" className={estado.erro && "erro"}>
        {mensagem}
      </p>
      <button className="botao" name="acao" value={estado.etapa} disabled={enviando}>
        {enviando ? "Aguarde…" : estado.etapa === "pedir" ? "Receber códigos" : "Trocar e-mail e sair"}
      </button>
      {estado.etapa === "confirmar" && (
        <button className="botao-de-texto" name="acao" value="recomecar" disabled={enviando}>
          Recomeçar
        </button>
      )}
    </form>
  );
}
