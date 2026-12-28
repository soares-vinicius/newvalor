"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { avancar, entrarComASenha, type Estado, type EstadoDaEntrada } from "./acoes";
import estilos from "./entrar.module.css";
import { LoginDaEmpresa } from "./formulario";

const INICIO: EstadoDaEntrada = { quem: "" };

export function EntradaComSenha({ autorizacao, falha }: { autorizacao: string; falha?: string }) {
  const [pelaEmpresa, setPelaEmpresa] = useState(false);
  if (pelaEmpresa) return <EntradaPelaEmpresa autorizacao={autorizacao} aoVoltar={() => setPelaEmpresa(false)} />;
  return <FormularioComSenha autorizacao={autorizacao} falha={falha} aoUsarEmpresa={() => setPelaEmpresa(true)} />;
}

type PropsDaSenha = { autorizacao: string; falha?: string; aoUsarEmpresa: () => void };

function FormularioComSenha({ autorizacao, falha, aoUsarEmpresa }: PropsDaSenha) {
  const [estado, enviar, enviando] = useActionState(entrarComASenha, INICIO);
  const senha = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (estado !== INICIO) senha.current?.focus();
  }, [estado]);
  const erro = estado === INICIO ? falha : estado.erro;
  return (
    <form action={enviar} className="formulario" noValidate>
      <input type="hidden" name="autorizacao" value={autorizacao} />
      <h1>Entrar no clube</h1>
      <div>
        <label htmlFor="quem">CPF ou matrícula</label>
        <p id="ajuda" className="ajuda">
          RH e parceiros usam o CNPJ. O e-mail também serve.
        </p>
        <input
          id="quem"
          name="quem"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={estado.quem}
          aria-invalid={!!erro}
          aria-describedby={erro ? "ajuda mensagem" : "ajuda"}
        />
      </div>
      <div>
        <label htmlFor="senha">Senha</label>
        <input
          ref={senha}
          id="senha"
          name="senha"
          type="password"
          autoComplete="current-password"
          aria-invalid={!!erro}
          aria-describedby={erro ? "mensagem" : undefined}
        />
      </div>
      <p id="mensagem" role="status" className={erro && "erro"}>
        {erro}
      </p>
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Entrar"}
      </button>
      <p>Primeiro acesso? Abra o convite que a sua empresa enviou e crie sua senha.</p>
      <p>Esqueceu a senha? Peça ao RH ou à equipe um novo acesso.</p>
      <div className={estilos.outras}>
        <button type="button" className="botao-de-texto" onClick={aoUsarEmpresa}>
          Usar o login da empresa
        </button>
      </div>
    </form>
  );
}

const PELA_EMPRESA: Estado = { etapa: "email", email: "" };

function EntradaPelaEmpresa({ autorizacao, aoVoltar }: { autorizacao: string; aoVoltar: () => void }) {
  const [estado, enviar, enviando] = useActionState(avancar, PELA_EMPRESA);
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => campo.current?.focus(), [estado]);
  if (estado.etapa === "empresa") return <LoginDaEmpresa {...{ email: estado.email, autorizacao, enviar, enviando }} />;
  return (
    <form action={enviar} className="formulario" noValidate>
      <input type="hidden" name="autorizacao" value={autorizacao} />
      <h1>Entrar pelo login da empresa</h1>
      <div>
        <label htmlFor="email">E-mail da empresa</label>
        <input
          ref={campo}
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue={estado.email}
          aria-invalid={!!estado.erro}
          aria-describedby="mensagem"
        />
      </div>
      <p id="mensagem" role="status" className={estado.erro && "erro"}>
        {estado.erro}
      </p>
      <button name="acao" value="ver-empresa" className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Continuar"}
      </button>
      <div className={estilos.outras}>
        <button type="button" className="botao-de-texto" onClick={aoVoltar}>
          Entrar com a senha
        </button>
      </div>
    </form>
  );
}
