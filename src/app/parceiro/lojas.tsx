"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Campos } from "@/app/campos";
import type { Loja } from "@/lojas/lojas";
import { cadastrar, novoCodigo, type EstadoDaLoja } from "./acoes";
import estilos from "./parceiro.module.css";

const INICIO: EstadoDaLoja = { dados: { nome: "", cidade: "" }, erros: {} };

const CAMPOS = [
  { nome: "nome", rotulo: "Nome da loja" },
  { nome: "cidade", rotulo: "Cidade" },
] as const;

export function LojasDaMarca({ lojas }: { lojas: Loja[] }) {
  // Ao trocar um código, o da loja recém-criada some da tela: pode ser justamente o que deixou de valer.
  const [trocou, setTrocou] = useState(false);
  return (
    <div className="colunas">
      <section className="cartao">
        <h2>Cadastrar loja</h2>
        <FormularioDeLoja esconderCodigo={trocou} aoEnviar={() => setTrocou(false)} />
      </section>
      <section>
        <h2>Suas lojas</h2>
        {lojas.length === 0 && <p>Nenhuma loja ainda.</p>}
        <ul className="cartoes">
          {lojas.map((loja) => (
            <ItemDaLoja key={loja.id} loja={loja} aoTrocar={() => setTrocou(true)} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function FormularioDeLoja({ esconderCodigo, aoEnviar }: { esconderCodigo: boolean; aoEnviar: () => void }) {
  const [estado, enviar, enviando] = useActionState(cadastrar, INICIO);
  return (
    <form action={enviar} onSubmit={aoEnviar} className="formulario" noValidate>
      <Campos campos={CAMPOS} dados={estado.dados} erros={estado.erros} />
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Cadastrar loja"}
      </button>
      <div role="status">
        {estado.criada && !esconderCodigo && <Codigo loja={estado.criada.nome} codigo={estado.criada.codigo} />}
      </div>
    </form>
  );
}

function Codigo({ loja, codigo }: { loja: string; codigo: string }) {
  return (
    <div className={estilos.codigo}>
      <p>Código da loja {loja}:</p>
      <p className={estilos.valor}>{codigo}</p>
      <p>Anote agora e entregue só a quem atende no caixa. Ele não aparece de novo.</p>
    </div>
  );
}

function ItemDaLoja({ loja, aoTrocar }: { loja: Loja; aoTrocar: () => void }) {
  const [estado, enviar, enviando] = useActionState(novoCodigo, null);
  const [confirmando, setConfirmando] = useState(false);
  const trocar = useRef<HTMLButtonElement>(null);
  const resultado = useRef<HTMLDivElement>(null);
  const manteve = useRef(false);
  // O botão usado some da tela; o foco vai para o resultado, ou volta para onde a pessoa estava.
  useEffect(() => {
    if (estado) resultado.current?.focus();
  }, [estado]);
  useEffect(() => {
    if (!confirmando && manteve.current) trocar.current?.focus();
    manteve.current = false;
  }, [confirmando]);
  return (
    <li className="cartao">
      <h3>{loja.nome}</h3>
      <p>{loja.cidade}</p>
      {confirmando ? (
        <form
          action={enviar}
          onSubmit={() => {
            setConfirmando(false);
            aoTrocar();
          }}
          className={estilos.confirmacao}
        >
          <input type="hidden" name="lojaId" value={loja.id} />
          <p>O código atual para de funcionar na hora. Continuar?</p>
          <button className="botao" autoFocus>
            Gerar novo código
          </button>
          <button type="button" className="botao-de-texto" onClick={() => {
              manteve.current = true;
              setConfirmando(false);
            }}
          >
            Manter o atual
          </button>
        </form>
      ) : (
        <button
          ref={trocar}
          className="botao-de-texto"
          disabled={enviando}
          aria-label={`Trocar código da loja ${loja.nome}`}
          onClick={() => setConfirmando(true)}
        >
          {enviando ? "Aguarde…" : "Trocar código"}
        </button>
      )}
      <div ref={resultado} role="status" tabIndex={-1}>
        {estado?.codigo && !confirmando && <Codigo loja={loja.nome} codigo={estado.codigo} />}
        {estado?.codigo === null && <p className="erro">Não foi possível trocar. Atualize a página e tente de novo.</p>}
      </div>
    </li>
  );
}
