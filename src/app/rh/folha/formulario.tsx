"use client";

import { useActionState } from "react";
import { Copiar } from "../divulgar/formularios";
import estilos from "../divulgar/divulgar.module.css";
import { agirNaFolha } from "./acoes";

export function Chave({ ligada }: { ligada: boolean }) {
  const [estado, agir, agindo] = useActionState(agirNaFolha, { aviso: "" });
  return (
    <form action={agir} className={estilos.acoes}>
      <p role="status">{estado.aviso}</p>
      {ligada && estado.chave && (
        <>
          <code className={estilos.endereco}>{estado.chave}</code>
          <Copiar texto={estado.chave} rotulo="Copiar chave" />
        </>
      )}
      {ligada ? (
        <details>
          <summary>Trocar a chave ou desligar</summary>
          <p>A chave atual para na hora, e a folha deixa de enviar até receber a nova. Ninguém perde o acesso por isso.</p>
          <button name="acao" value="criar" className="botao-de-texto" disabled={agindo}>
            Trocar a chave
          </button>{" "}
          <button name="acao" value="desligar" className="botao-de-texto" disabled={agindo}>
            Desligar a ligação
          </button>
        </details>
      ) : (
        <button name="acao" value="criar" className="botao" disabled={agindo}>
          {agindo ? "Aguarde…" : "Criar a chave"}
        </button>
      )}
    </form>
  );
}
