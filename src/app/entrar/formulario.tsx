"use client";

import { useActionState, useEffect, useRef } from "react";
import { avancar, type Estado } from "./acoes";
import estilos from "./entrar.module.css";

const INICIO: Estado = { etapa: "email", email: "" };

export function FormularioDeEntrada({ autorizacao, falha }: { autorizacao: string; falha?: string }) {
  const [estado, enviar, enviando] = useActionState(avancar, INICIO);
  const campo = useRef<HTMLInputElement>(null);
  const noCodigo = estado.etapa === "codigo";

  // Leva o foco ao campo que precisa de atenção ao mudar de etapa ou ao dar erro.
  useEffect(() => {
    if (estado !== INICIO) campo.current?.focus();
  }, [estado]);

  const erro = estado === INICIO ? falha : estado.erro;
  const mensagem = erro ?? estado.aviso;
  const descricao = mensagem ? "ajuda mensagem" : "ajuda";

  if (estado.etapa === "empresa") return <LoginDaEmpresa {...{ email: estado.email, autorizacao, enviar, enviando }} />;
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
            aria-invalid={!!erro}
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
            aria-invalid={!!erro}
            aria-describedby={descricao}
          />
        </>
      )}
      <p id="mensagem" role="status" className={erro && "erro"}>
        {mensagem}
      </p>
      <button name="acao" value={noCodigo ? "entrar" : "pedir"} disabled={enviando} className="botao">
        {enviando ? "Aguarde…" : noCodigo ? "Entrar" : "Receber código"}
      </button>
      {!noCodigo && (
        <div className={estilos.outras}>
          <button className="botao-de-texto" name="acao" value="ver-empresa" disabled={enviando}>
            Usar o login da empresa
          </button>
        </div>
      )}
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

type PropsDoLogin = { email: string; autorizacao: string; enviar: (dados: FormData) => void; enviando: boolean };

/** Antes de sair do site, a pessoa sabe para onde vai e o que a empresa consegue ver. */
export function LoginDaEmpresa({ email, autorizacao, enviar, enviando }: PropsDoLogin) {
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus(), []);
  return (
    <form action={enviar} className="formulario">
      <input type="hidden" name="autorizacao" value={autorizacao} />
      <input type="hidden" name="email" value={email} />
      <h1 ref={titulo} tabIndex={-1}>
        Entrar pelo login da empresa
      </h1>
      <p>
        Você vai entrar com <strong>{email.trim()}</strong> na página da sua empresa e voltar para cá. Sua senha não passa por
        nós.
      </p>
      <p>A empresa pode ver, no sistema dela, que você entrou e quando. Ela não vê o que você faz aqui.</p>
      <button name="acao" value="empresa" disabled={enviando} className="botao">
        {enviando ? "Aguarde…" : "Continuar"}
      </button>
      <div className={estilos.outras}>
        <button className="botao-de-texto" name="acao" value="trocar-email" disabled={enviando}>
          Voltar
        </button>
      </div>
    </form>
  );
}
