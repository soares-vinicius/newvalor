"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import type { Filtro, Lista, Pessoa, Situacao } from "@/colaboradores/listar";
import { buscar, desligar } from "./acoes";
import estilos from "./colaboradores.module.css";
import { JanelaDeDesligar } from "./janela-de-desligar";

const FALHA = "Não foi possível concluir. Confira a internet e tente de novo.";

export function ListaDePessoas({ inicial }: { inicial: Lista }) {
  const [lista, setLista] = useState(inicial);
  const [aviso, setAviso] = useState<{ texto: string; erro?: boolean }>();
  const [escolhida, setEscolhida] = useState<Pessoa>();
  const [ocupado, iniciar] = useTransition();
  const janela = useRef<HTMLDialogElement>(null);
  const mensagem = useRef<HTMLParagraphElement>(null);

  const aoBuscar = (filtro: Filtro) =>
    iniciar(async () => {
      try {
        const nova = await buscar(filtro);
        setLista(nova);
        setAviso({ texto: nova.total === 1 ? "1 pessoa encontrada." : `${numero(nova.total)} pessoas encontradas.` });
      } catch {
        setAviso({ texto: FALHA, erro: true });
      }
    });

  const irPara = (pagina: number) =>
    iniciar(async () => {
      try {
        const nova = await buscar({ ...lista.filtro, pagina });
        setLista(nova);
        setAviso({ texto: `Página ${numero(nova.filtro.pagina)} de ${numero(nova.paginas)}.` });
        // A lista é longa: sem isto, a pessoa ficaria no fim da página nova.
        mensagem.current?.focus();
      } catch {
        setAviso({ texto: FALHA, erro: true });
      }
    });

  const aoDesligar = (pessoa: Pessoa) =>
    iniciar(async () => {
      try {
        const { desligou, lista: nova } = await desligar(pessoa.id, lista.filtro);
        setLista(nova);
        setAviso(
          desligou
            ? { texto: `${pessoa.email ?? SEM_EMAIL} não tem mais acesso.` }
            : { texto: "Esta pessoa já estava desligada ou não está mais na lista." },
        );
      } catch {
        setAviso({ texto: FALHA, erro: true });
      }
      janela.current?.close();
      // O botão que abriu a janela pode ter sumido; o foco vai para o resultado.
      mensagem.current?.focus();
    });

  const filtrada = lista.filtro.busca !== "" || lista.filtro.situacao !== "todas";
  const { pagina } = lista.filtro;
  return (
    <>
      <form
        role="search"
        className={`formulario ${estilos.busca}`}
        onSubmit={(evento) => {
          evento.preventDefault();
          const dados = new FormData(evento.currentTarget);
          aoBuscar({ busca: String(dados.get("busca") ?? ""), situacao: dados.get("situacao") as Situacao, pagina: 1 });
        }}
      >
        <div>
          <label htmlFor="busca">Buscar por nome, e-mail, matrícula ou CPF completo</label>
          <input id="busca" name="busca" type="search" autoComplete="off" />
        </div>
        <div>
          <label htmlFor="situacao">Situação</label>
          <select id="situacao" name="situacao">
            <option value="todas">Todas</option>
            <option value="com_acesso">Com acesso</option>
            <option value="perfil_a_conferir">Perfil a conferir</option>
            <option value="email_a_confirmar">E-mail a confirmar</option>
            <option value="sem_email">Sem e-mail</option>
            <option value="desligadas">Desligadas</option>
          </select>
        </div>
        <button className="botao" disabled={ocupado}>
          Buscar
        </button>
      </form>

      <p ref={mensagem} role="status" tabIndex={-1} className={aviso?.erro ? "erro" : estilos.aviso}>
        {aviso?.texto}
      </p>

      {lista.total === 0 && (
        <p>{filtrada ? "Ninguém encontrado. Mude a busca ou a situação." : "Nenhum colaborador ainda. Cadastre uma pessoa ou importe a planilha."}</p>
      )}
      {lista.pessoas.length > 0 && (
        <ul className={`cartao ${estilos.lista}`}>
          {lista.pessoas.map((pessoa) => (
            <li key={pessoa.id}>
              <span className={estilos.pessoa}>
                {pessoa.nome && <strong>{pessoa.nome}</strong>}
                <Link href={`/rh/colaboradores/${pessoa.id}`} className="link">
                  {pessoa.email ?? SEM_EMAIL}
                </Link>
              </span>
              {pessoa.perfilAConferir && <span className="etiqueta">Perfil a conferir</span>}
              {pessoa.emailAConfirmar && <span className="etiqueta">E-mail a confirmar</span>}
              <span className={pessoa.desligada || !pessoa.email ? "etiqueta" : "etiqueta etiqueta-ativa"}>
                {pessoa.desligada ? "Desligada" : pessoa.email ? "Com acesso" : "À espera do convite"}
              </span>
              {!pessoa.desligada && (
                <button
                  className="botao-de-texto"
                  aria-label={`Desligar ${pessoa.email ?? SEM_EMAIL}`}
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
      {lista.paginas > 1 && (
        <nav aria-label="Páginas da lista" className={estilos.paginas}>
          <button className="botao botao-secundario" disabled={ocupado || pagina === 1} onClick={() => irPara(pagina - 1)}>
            Anterior
          </button>
          <span>
            Página {numero(pagina)} de {numero(lista.paginas)}
          </span>
          <button
            className="botao botao-secundario"
            disabled={ocupado || pagina === lista.paginas}
            onClick={() => irPara(pagina + 1)}
          >
            Próxima
          </button>
        </nav>
      )}

      <JanelaDeDesligar
        ref={janela}
        email={escolhida && (escolhida.email ?? SEM_EMAIL)}
        ocupado={ocupado}
        aoConfirmar={() => escolhida && aoDesligar(escolhida)}
      />
    </>
  );
}

/** Quem ainda não entrou pelo convite. */
const SEM_EMAIL = "Pessoa sem e-mail";
const numero = (valor: number) => valor.toLocaleString("pt-BR");
