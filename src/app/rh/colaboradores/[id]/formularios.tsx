"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { Campos } from "@/app/campos";
import type { Ficha } from "@/colaboradores/ficha";
import { JanelaDeDesligar } from "../janela-de-desligar";
import {
  desligarDaFicha,
  mudarEmail,
  refazerEntrada,
  reativarDaFicha,
  validarCpf,
  validarPerfil,
  type EstadoDoCpf,
  type EstadoDoEmail,
} from "./acoes";

export function EmailDaPessoa({ ficha }: { ficha: Ficha }) {
  const [estado, enviar, enviando] = useActionState<EstadoDoEmail, FormData>(mudarEmail.bind(null, ficha.id), { email: "" });
  return (
    <>
      {ficha.emailNovo && (
        <form action={enviar}>
          <input type="hidden" name="email" value={ficha.email ?? ""} />
          <p>
            Troca para <strong>{ficha.emailNovo}</strong> à espera da confirmação da pessoa.
          </p>
          <button className="botao-de-texto" disabled={enviando}>
            Cancelar a troca
          </button>
        </form>
      )}
      <form action={enviar} className="formulario" noValidate>
        <Campos
          campos={[{ nome: "email", rotulo: "Novo e-mail", tipo: "email" }]}
          dados={{ email: estado.email }}
          erros={{ email: estado.erro }}
        />
        <button className="botao" disabled={enviando}>
          {enviando ? "Aguarde…" : ficha.email ? "Corrigir e-mail" : "Salvar e-mail"}
        </button>
        <p role="status">{estado.aviso}</p>
      </form>
    </>
  );
}

export function ValidacaoDoPerfil({ id, lido, conferidoEm }: { id: string; lido: string; conferidoEm: string | null }) {
  const [estado, enviar, enviando] = useActionState(validarPerfil.bind(null, id, lido), {});
  return (
    <form action={enviar} className="formulario">
      {!conferidoEm && (
        <button className="botao" disabled={enviando}>
          {enviando ? "Aguarde…" : "Validar os dados"}
        </button>
      )}
      <p role="status" className={estado.erro && "erro"}>
        {conferidoEm ? `Dados validados em ${conferidoEm}.` : estado.erro}
      </p>
    </form>
  );
}

export function CpfDaPessoa({ id }: { id: string }) {
  const [estado, enviar, enviando] = useActionState<EstadoDoCpf, FormData>(validarCpf.bind(null, id), { cpf: "" });
  return (
    <form action={enviar} className="formulario" noValidate>
      <Campos
        campos={[{ nome: "cpf", rotulo: "CPF do documento", teclado: "numeric" }]}
        dados={{ cpf: estado.cpf }}
        erros={{ cpf: estado.erro }}
      />
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Conferir CPF"}
      </button>
      {estado.diferente && (
        <button name="acao" value="corrigir" className="botao botao-secundario" disabled={enviando}>
          Usar este CPF no cadastro
        </button>
      )}
      <p role="status">{estado.aviso}</p>
    </form>
  );
}

export function RefazerEntrada({ id }: { id: string }) {
  const [estado, enviar, enviando] = useActionState(refazerEntrada.bind(null, id), {});
  return (
    <form action={enviar} className="formulario">
      <label>
        <input type="checkbox" name="certeza" value="sim" required /> Entendi que a conta atual acaba agora
      </label>
      <button className="botao botao-secundario" disabled={enviando}>
        {enviando ? "Aguarde…" : "Refazer a entrada"}
      </button>
      <p role="status" className={estado.erro && "erro"}>
        {estado.erro}
      </p>
    </form>
  );
}

export function Desligamento({ ficha }: { ficha: Ficha }) {
  const [erro, setErro] = useState<string>();
  const [ocupado, iniciar] = useTransition();
  const janela = useRef<HTMLDialogElement>(null);
  const mensagem = useRef<HTMLParagraphElement>(null);

  const mudarAcesso = (mudar: (id: string) => Promise<boolean>) =>
    iniciar(async () => {
      try {
        await mudar(ficha.id);
        setErro(undefined);
      } catch {
        setErro("Não foi possível concluir. Confira a internet e tente de novo.");
      }
      janela.current?.close();
      // O botão usado some; o foco vai para o resultado.
      mensagem.current?.focus();
    });

  return (
    <>
      <p ref={mensagem} role="status" tabIndex={-1} className={erro ? "erro" : undefined}>
        {erro ??
          (ficha.desligada
            ? "Esta pessoa foi desligada e não tem mais acesso."
            : ficha.email
              ? "Esta pessoa tem acesso ao clube."
              : "Esta pessoa ainda não entrou pelo convite da empresa.")}
      </p>
      {ficha.desligada ? (
        <div className="formulario">
          <p>Se a pessoa voltou à empresa, reative. Ela entra {ficha.email ? "com o mesmo e-mail" : "pelo convite da empresa"} e aceita os termos de novo.</p>
          <button className="botao" disabled={ocupado} onClick={() => mudarAcesso(reativarDaFicha)}>
            {ocupado ? "Aguarde…" : "Reativar o acesso"}
          </button>
        </div>
      ) : (
        <button className="botao-de-texto" onClick={() => janela.current?.showModal()}>
          Desligar esta pessoa
        </button>
      )}
      <JanelaDeDesligar ref={janela} email={ficha.email ?? "Pessoa sem e-mail"} ocupado={ocupado} aoConfirmar={() => mudarAcesso(desligarDaFicha)} />
    </>
  );
}
