"use client";

import { useRef, useState, useTransition } from "react";
import type { Lista, Pessoa } from "@/colaboradores/listar";
import { buscar, desligar } from "./acoes";
import estilos from "./colaboradores.module.css";

const FALHA = "Não foi possível concluir. Confira a internet e tente de novo.";

export function ListaDePessoas({ inicial }: { inicial: Lista }) {
  const [lista, setLista] = useState(inicial);
  const [aviso, setAviso] = useState<{ texto: string; erro?: boolean }>();
  const [escolhida, setEscolhida] = useState<Pessoa>();
  const [ocupado, iniciar] = useTransition();
  const janela = useRef<HTMLDialogElement>(null);
  const mensagem = useRef<HTMLParagraphElement>(null);

  const aoBuscar = (busca: string) =>
    iniciar(async () => {
      try {
        const nova = await buscar(busca);
        setLista(nova);
        setAviso({ texto: nova.total === 1 ? "1 pessoa encontrada." : `${numero(nova.total)} pessoas encontradas.` });
      } catch {
        setAviso({ texto: FALHA, erro: true });
      }
    });

  const aoDesligar = (pessoa: Pessoa) =>
    iniciar(async () => {
      try {
        const { desligou, lista: nova } = await desligar(pessoa.id, lista.busca);
        setLista(nova);
        setAviso(
          desligou
            ? { texto: `${pessoa.email} não tem mais acesso.` }
            : { texto: "Esta pessoa já estava desligada ou não está mais na lista." },
        );
      } catch {
        setAviso({ texto: FALHA, erro: true });
      }
      janela.current?.close();
      // O botão que abriu a janela pode ter sumido; o foco vai para o resultado.
      mensagem.current?.focus();
    });

  return (
    <>
      <form
        role="search"
        className={`formulario ${estilos.busca}`}
        onSubmit={(evento) => {
          evento.preventDefault();
          aoBuscar(String(new FormData(evento.currentTarget).get("busca") ?? ""));
        }}
      >
        <div>
          <label htmlFor="busca">Buscar por e-mail</label>
          <input id="busca" name="busca" type="search" autoComplete="off" />
        </div>
        <button className="botao" disabled={ocupado}>
          Buscar
        </button>
      </form>

      <p ref={mensagem} role="status" tabIndex={-1} className={aviso?.erro ? "erro" : estilos.aviso}>
        {aviso?.texto}
      </p>

      {lista.total === 0 && (
        <p>{lista.busca ? "Ninguém com este e-mail. Confira o que digitou." : "Nenhum colaborador ainda. Cadastre uma pessoa ou importe a planilha."}</p>
      )}
      {lista.pessoas.length > 0 && (
        <ul className={`cartao ${estilos.lista}`}>
          {lista.pessoas.map((pessoa) => (
            <li key={pessoa.id}>
              <span className={estilos.pessoa}>{pessoa.email}</span>
              <span className={pessoa.desligada ? "etiqueta" : "etiqueta etiqueta-ativa"}>
                {pessoa.desligada ? "Desligada" : "Com acesso"}
              </span>
              {!pessoa.desligada && (
                <button
                  className="botao-de-texto"
                  aria-label={`Desligar ${pessoa.email}`}
                  onClick={() => {
                    setEscolhida(pessoa);
                    janela.current?.showModal();
                  }}
                >
                  Desligar
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {lista.total > lista.pessoas.length && (
        <p>
          Mostrando {lista.pessoas.length} de {numero(lista.total)} pessoas. Use a busca para encontrar as outras.
        </p>
      )}

      <dialog ref={janela} className={estilos.janela} aria-labelledby="titulo-desligar" aria-describedby="efeito-desligar">
        <h2 id="titulo-desligar">Desligar esta pessoa?</h2>
        <p className={estilos.email}>{escolhida?.email}</p>
        <p id="efeito-desligar">
          O acesso é encerrado agora, mesmo se ela estiver usando o clube, e os cupons não usados são cancelados. Não dá
          para desfazer por aqui.
        </p>
        <button className="botao" autoFocus disabled={ocupado} onClick={() => janela.current?.close()}>
          Manter acesso
        </button>
        <button className={`botao ${estilos.perigo}`} disabled={ocupado} onClick={() => escolhida && aoDesligar(escolhida)}>
          {ocupado ? "Desligando…" : "Desligar e bloquear"}
        </button>
      </dialog>
    </>
  );
}

const numero = (valor: number) => valor.toLocaleString("pt-BR");
