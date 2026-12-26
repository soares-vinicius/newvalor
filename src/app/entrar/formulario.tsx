"use client";

import { useActionState, useEffect, useRef } from "react";
import { avancar, type Estado } from "./acoes";
import estilos from "./entrar.module.css";

const INICIO: Estado = { etapa: "email", email: "" };

export function FormularioDeEntrada({ autorizacao }: { autorizacao: string }) {
  const [estado, enviar, enviando] = useActionState(avancar, INICIO);
  const campo = useRef<HTMLInputElement>(null);
  const noCodigo = estado.etapa === "codigo";

  // Leva o foco ao campo que precisa de atenção ao mudar de etapa ou ao dar erro.
  useEffect(() => {
    if (estado !== INICIO) campo.current?.focus();
  }, [estado]);

  const mensagem = estado.erro ?? estado.aviso;
  const descricao = mensagem ? "ajuda mensagem" : "ajuda";

  return (
    <form action={enviar} className="formulario" noValidate>
      <input type="hidden" name="autorizacao" value={autorizacao} />
      <h1>{noCodigo ? "Digite o código" : "Entrar no clube"}</h1>
      {noCodigo ? (
        <>
          <p id="ajuda">
            Se <strong>{estado.email.trim()}</strong> estiver cadastrado, você receberá um código de 6 números. Ele vale
            por 10 minutos.
          </p>
          <input type="hidden" name="email" value={estado.email} />
          <label htmlFor="codigo">Código</label>
          <input
            key="codigo"
            ref={campo}
            id="codigo"
            name="codigo"
            className={estilos.codigo}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            aria-invalid={!!estado.erro}
            aria-describedby={descricao}
          />
        </>
      ) : (
        <>
          <p id="ajuda">Use o e-mail que a sua empresa cadastrou. Enviaremos um código, sem senha.</p>
          <label htmlFor="email">E-mail</label>
          <input
            key="email"
            ref={campo}
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={estado.email}
            aria-invalid={!!estado.erro}
            aria-describedby={descricao}
          />
        </>
      )}
      <p id="mensagem" role="status" className={estado.erro && "erro"}>
        {mensagem}
      </p>
      <button name="acao" value={noCodigo ? "entrar" : "pedir"} disabled={enviando} className="botao">
        {enviando ? "Aguarde…" : noCodigo ? "Entrar" : "Receber código"}
      </button>
      {noCodigo && (
        <div className={estilos.outras}>
          <button className="botao-de-texto" name="acao" value="reenviar" disabled={enviando}>
            Pedir outro código
          </button>
          <button className="botao-de-texto" name="acao" value="trocar-email" disabled={enviando}>
            Trocar o e-mail
          </button>
        </div>
      )}
    </form>
  );
}
