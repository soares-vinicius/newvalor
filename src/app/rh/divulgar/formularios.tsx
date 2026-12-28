"use client";

import { useActionState, useState } from "react";
import { agirNoConvite, lembrar } from "./acoes";
import estilos from "./divulgar.module.css";

export function Convite({ ligado, endereco }: { ligado: boolean; endereco: string }) {
  const [aviso, agir, agindo] = useActionState(agirNoConvite, "");
  return (
    <form action={agir} className={estilos.acoes}>
      {ligado ? (
        <>
          <p className={estilos.endereco}>{endereco}</p>
          <Copiar texto={endereco} rotulo="Copiar endereço" secundario />
          <details>
            <summary>Trocar ou desligar o convite</summary>
            <p>Ao trocar ou desligar, o endereço e os cartazes atuais param de funcionar. Quem já entrou não perde o acesso.</p>
            <button name="acao" value="trocar" className="botao-de-texto" disabled={agindo}>
              Trocar o endereço
            </button>{" "}
            <button name="acao" value="desligar" className="botao-de-texto" disabled={agindo}>
              Desligar o convite
            </button>
          </details>
        </>
      ) : (
        <button name="acao" value="ligar" className="botao" disabled={agindo}>
          {agindo ? "Aguarde…" : "Ligar o convite"}
        </button>
      )}
      <p role="status">{aviso}</p>
    </form>
  );
}

export function Copiar({ texto, rotulo, secundario }: { texto: string; rotulo: string; secundario?: boolean }) {
  const [aviso, setAviso] = useState("");
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setAviso("Copiado.");
    } catch {
      setAviso("Não deu para copiar. Selecione o texto e copie.");
    }
  };
  return (
    <span className={estilos.copiar}>
      <button type="button" className={secundario ? "botao botao-secundario" : "botao"} onClick={copiar}>
        {rotulo}
      </button>
      <span role="status">{aviso}</span>
    </span>
  );
}

export function Lembrete({ proximo }: { proximo: string | null }) {
  const [aviso, enviar, enviando] = useActionState(lembrar, "");
  return (
    <form action={enviar} className={estilos.acoes}>
      {proximo ? (
        <p>O próximo lembrete pode sair a partir de {proximo}.</p>
      ) : (
        <button className="botao" disabled={enviando}>
          {enviando ? "Aguarde…" : "Enviar lembrete"}
        </button>
      )}
      <p role="status">{aviso}</p>
    </form>
  );
}
