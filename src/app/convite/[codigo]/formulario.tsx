"use client";

import { useActionState, useEffect, useRef } from "react";
import { Campos } from "@/app/campos";
import entrada from "@/app/entrar/entrar.module.css";
import { avancar, avancarFamiliar, type EstadoDoConvite } from "./acoes";

const INICIO: EstadoDoConvite = { etapa: "dados", dados: { cpf: "", email: "" }, erros: {} };

const campos = (familiar: boolean) =>
  [
    {
      nome: "cpf",
      rotulo: "CPF",
      teclado: "numeric",
      ajuda: familiar
        ? "Só para cada pessoa ter uma conta. O número não fica guardado."
        : "Só para achar você na lista da empresa. O número não fica guardado.",
    },
    {
      nome: "email",
      rotulo: "Seu e-mail",
      tipo: "email",
      preenchimento: "email",
      ajuda: familiar ? "Você entra sempre com ele. A empresa não o vê." : "Pode ser pessoal. O RH vai ver este e-mail.",
    },
  ] as const;

type Props = { convite: string; empresa: string; familiar?: boolean };

export function FormularioDoConvite({ convite, empresa, familiar = false }: Props) {
  const [estado, enviar, enviando] = useActionState((familiar ? avancarFamiliar : avancar).bind(null, convite), INICIO);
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
        <p>
          {familiar
            ? `Alguém que trabalha na ${empresa} convidou você para usar os descontos. Diga em qual e-mail quer receber o código, sem senha.`
            : "O RH já cadastrou você. Confirme seu CPF e diga em qual e-mail quer receber o código, sem senha."}
        </p>
        <Campos campos={campos(familiar)} dados={estado.dados} erros={estado.erros} />
        {familiar && (
          <label>
            {/* Depois do envio, o React volta a caixa para o estado com que ela nasceu. A chave a recria com o atual. */}
            <input key={String(estado.adulto)} type="checkbox" name="adulto" value="sim" defaultChecked={estado.adulto} /> Tenho 18
            anos ou mais
          </label>
        )}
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
        {familiar ? "Enviamos uma mensagem para " : "Se o CPF estiver na lista, "}
        <strong>{estado.dados.email.trim()}</strong>
        {familiar ? ", com um código de 6 números" : " recebe um código de 6 números"}, que vale por 10 minutos. Não chegou?{" "}
        {familiar ? "Confira o e-mail digitado." : "Confira os dados ou fale com o RH."}
      </p>
      <input type="hidden" name="cpf" value={estado.dados.cpf} />
      <input type="hidden" name="email" value={estado.dados.email} />
      {familiar && <input type="hidden" name="adulto" value="sim" />}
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
