"use client";

import { useActionState } from "react";
import { Campos } from "@/app/campos";
import type { LoginAtual } from "@/login-da-empresa/configurar";
import estilos from "../../admin.module.css";
import { BotaoComConfirmacao } from "../../confirmar";
import { agirNoLogin } from "./acoes";

const CAMPOS = [
  {
    nome: "emissor",
    rotulo: "Endereço do serviço de login",
    ajuda: "Microsoft: https://login.microsoftonline.com/(ID do locatário)/v2.0. Google: https://accounts.google.com",
  },
  { nome: "cliente", rotulo: "ID do cliente" },
  { nome: "segredo", rotulo: "Segredo do cliente", ajuda: "Fica guardado cifrado e não aparece de novo. Em branco, continua o atual." },
  {
    nome: "dominios",
    rotulo: "Domínios de e-mail da empresa",
    ajuda: "Separe por vírgula. Confira antes que o domínio é mesmo da empresa: o login dela abre as contas com esse e-mail.",
  },
] as const;

type Props = { empresaId: string; nome: string; atual: LoginAtual | null; retorno: string };

export function FormularioDoLogin({ empresaId, nome, atual, retorno }: Props) {
  const [estado, enviar, enviando] = useActionState(agirNoLogin, {
    dados: { emissor: "", cliente: "", dominios: "", ...atual, segredo: "" },
    obrigatorio: atual?.obrigatorio ?? false,
    erros: {},
  });
  return (
    <>
      <form action={enviar} className="formulario" noValidate>
        <input type="hidden" name="empresaId" value={empresaId} />
        <p className={estilos.ajuda}>
          Endereço de retorno, para a TI da empresa cadastrar: <span className={estilos.retorno}>{retorno}</span>
        </p>
        <Campos campos={CAMPOS} dados={estado.dados} erros={estado.erros} />
        <label className={estilos.escolha}>
          <input key={String(estado.obrigatorio)} type="checkbox" name="obrigatorio" defaultChecked={estado.obrigatorio} />
          Aceitar só o login da empresa nesses domínios, sem código por e-mail
        </label>
        <button className="botao" disabled={enviando}>
          {enviando ? "Aguarde…" : atual ? "Salvar o login" : "Ligar o login"}
        </button>
        <p role="status">{estado.aviso}</p>
      </form>
      {atual && (
        <form action={enviar}>
          <input type="hidden" name="empresaId" value={empresaId} />
          <BotaoComConfirmacao
            rotulo="Desligar o login"
            nome={nome}
            aviso="Todos voltam a entrar por código. Para ligar de novo, será preciso o segredo."
            campo="acao"
            valor="desligar"
            enviando={enviando}
          />
        </form>
      )}
    </>
  );
}
