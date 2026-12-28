"use client";

import { useActionState, useEffect, useRef } from "react";
import { Campos } from "@/app/campos";
import entrada from "@/app/entrar/entrar.module.css";
import { avancar, type EstadoDoConvite } from "./acoes";

const INICIO: EstadoDoConvite = { etapa: "dados", dados: { cpf: "", email: "" }, erros: {} };

const CAMPOS = [
  { nome: "cpf", rotulo: "CPF", teclado: "numeric", ajuda: "Só para achar você na lista da empresa. O número não fica guardado." },
  { nome: "email", rotulo: "Seu e-mail", tipo: "email", preenchimento: "email", ajuda: "Pode ser pessoal. O RH vai ver este e-mail." },
] as const;

export function FormularioDoConvite({ convite, empresa }: { convite: string; empresa: string }) {
  const [estado, enviar, enviando] = useActionState(avancar.bind(null, convite), INICIO);
  const codigo = useRef<HTMLInputElement>(null);
  const noCodigo = estado.etapa === "codigo";
  useEffect(() => {
    if (estado.etapa === "codigo") codigo.current?.focus();
  }, [estado]);

  const mensagem = estado.erro ?? estado.aviso;
  const status = (
    <p id="mensagem" role="status" className={estado.erro && "erro"}>
      {mensagem}
    </p>
  );

  if (!noCodigo) {
    return (
      <form action={enviar} className="formulario" noValidate>
        <h1>Entrar no clube da {empresa}</h1>
        <p>O RH já cadastrou você. Confirme seu CPF e diga em qual e-mail quer receber o código, sem senha.</p>
        <Campos campos={CAMPOS} dados={estado.dados} erros={estado.erros} />
        {status}
        <button name="acao" value="pedir" className="botao" disabled={enviando}>
          {enviando ? "Aguarde…" : "Receber código"}
        </button>
      </form>
    );
  }
  return (
    <form action={enviar} className="formulario" noValidate>
      <h1>Digite o código</h1>
      <p id="ajuda">
        Se o CPF estiver na lista, <strong>{estado.dados.email.trim()}</strong> recebe um código de 6 números, que vale por 10
        minutos. Não chegou? Confira os dados ou fale com o RH.
      </p>
      <input type="hidden" name="cpf" value={estado.dados.cpf} />
      <input type="hidden" name="email" value={estado.dados.email} />
      <label htmlFor="codigo">Código</label>
      <input
        ref={codigo}
        id="codigo"
        name="codigo"
        className={entrada.codigo}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        aria-invalid={!!estado.erro}
        aria-describedby={mensagem ? "ajuda mensagem" : "ajuda"}
      />
      {status}
      <button name="acao" value="entrar" className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Entrar"}
      </button>
      <div className={entrada.outras}>
        <button className="botao-de-texto" name="acao" value="reenviar" disabled={enviando}>
          Pedir outro código
        </button>
        <button className="botao-de-texto" name="acao" value="corrigir" disabled={enviando}>
          Corrigir os dados
        </button>
      </div>
    </form>
  );
}
