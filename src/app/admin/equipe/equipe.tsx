"use client";

import { useActionState, useEffect, useRef } from "react";
import { Campos } from "@/app/campos";
import type { PessoaDaEquipe } from "@/equipe/equipe";
import { BotaoComConfirmacao } from "../confirmar";
import { LinkDeAcesso } from "../link-de-acesso";
import { dar, gerarLink, retirar, type EstadoDoAcesso } from "./acoes";

const INICIO: EstadoDoAcesso = { dados: { email: "" }, erros: {} };
const CAMPOS = [{ nome: "email", rotulo: "E-mail da pessoa", tipo: "email" }] as const;

export function FormularioDeAcesso() {
  const [estado, enviar, enviando] = useActionState(dar, INICIO);
  return (
    <form action={enviar} className="formulario" noValidate>
      <Campos campos={CAMPOS} dados={estado.dados} erros={estado.erros} />
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Dar acesso de Admin"}
      </button>
      <p role="status">{estado.aviso}</p>
      <LinkDeAcesso link={estado.link} />
    </form>
  );
}

export function FormularioDoLink() {
  const [estado, enviar, enviando] = useActionState(gerarLink, INICIO);
  return (
    <form action={enviar} className="formulario" noValidate>
      <Campos campos={[{ nome: "email", rotulo: "E-mail da conta", tipo: "email" }]} dados={estado.dados} erros={estado.erros} />
      <button className="botao botao-secundario" disabled={enviando}>
        {enviando ? "Aguarde…" : "Criar link de senha"}
      </button>
      <p role="status">{estado.aviso}</p>
      <LinkDeAcesso link={estado.link} />
    </form>
  );
}

export function ListaDaEquipe({ pessoas, podeMudar }: { pessoas: PessoaDaEquipe[]; podeMudar: boolean }) {
  const [estado, enviar, enviando] = useActionState(retirar, null);
  const aviso = useRef<HTMLParagraphElement>(null);
  // Quem saiu some da lista, e o botão também: o foco vai para o aviso.
  useEffect(() => {
    if (estado) aviso.current?.focus();
  }, [estado]);
  return (
    <>
      <p ref={aviso} role="status" tabIndex={-1} className={estado?.falhou ? "erro" : undefined}>
        {estado?.texto}
      </p>
      <ul className="cartoes">
        {pessoas.map(({ id, email, voce }) => (
          <li key={id} className="cartao">
            <h3>{email}</h3>
            {voce && <p>É você. Só outra pessoa da equipe pode retirar o seu acesso.</p>}
            {!voce && podeMudar && (
              <form action={enviar}>
                <BotaoComConfirmacao
                  rotulo="Retirar acesso"
                  nome={email}
                  aviso="A pessoa sai na hora e não entra mais como Admin."
                  campo="usuarioId"
                  valor={id}
                  enviando={enviando}
                />
              </form>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
