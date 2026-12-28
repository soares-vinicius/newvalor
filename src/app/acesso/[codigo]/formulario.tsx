"use client";

import { useActionState } from "react";
import { Campos } from "@/app/campos";
import { CAMPOS_DA_SENHA } from "@/app/senha";
import { criarSenha } from "./acoes";

const VAZIO = { senha: "", repetida: "" };

export function FormularioDaSenha({ codigo, email }: { codigo: string; email: string }) {
  const [estado, enviar, enviando] = useActionState(criarSenha.bind(null, codigo), { erros: {} });
  return (
    <form action={enviar} className="formulario" noValidate>
      <h1>Crie sua senha</h1>
      <p>
        Ela vale para a conta <strong>{email}</strong>. Só você deve saber a senha: ninguém da equipe vai pedir.
      </p>
      {/* O navegador guarda a senha junto com o e-mail. */}
      <input type="hidden" name="email" autoComplete="username" value={email} readOnly />
      <Campos campos={CAMPOS_DA_SENHA} dados={VAZIO} erros={estado.erros} />
      <p role="status" className={estado.erro && "erro"}>
        {estado.erro}
      </p>
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Salvar e entrar"}
      </button>
    </form>
  );
}
