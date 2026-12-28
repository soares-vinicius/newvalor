"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { CupomAAvaliar } from "@/cupons/avaliar";
import { responder } from "./acoes";
import estilos from "./cupons.module.css";

const RESPOSTAS = {
  sim: "Você disse que o cupom funcionou. Obrigado!",
  nao: "Você avisou que a loja recusou. Vamos conferir com ela.",
  conferida: "Conferimos com a loja. Pode usar esta promoção de novo.",
};

/** "Funcionou na loja?". A resposta pode mudar até a equipe conferir. */
export function Funcionou({ cupom: { id, titulo, funcionou, conferida, lojas } }: { cupom: CupomAAvaliar }) {
  const [escolhendo, setEscolhendo] = useState(false);
  const situacao = conferida ? "conferida" : funcionou === null ? null : funcionou ? "sim" : "nao";
  const [falha, enviar, enviando] = useActionState(async (anterior: string | null, formulario: FormData) => {
    const erro = await responder(anterior, formulario);
    setEscolhendo(false);
    return erro;
  }, null);

  // O botão tocado some depois da resposta; o foco vai para o texto que ficou no lugar.
  const resposta = useRef<HTMLParagraphElement>(null);
  const antes = useRef(situacao);
  useEffect(() => {
    if (antes.current !== situacao) resposta.current?.focus();
    antes.current = situacao;
  }, [situacao]);
  const lista = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    if (escolhendo) lista.current?.focus();
  }, [escolhendo]);

  const recusar = (rotulo: string, classe: string) =>
    lojas.length > 1 ? (
      <button type="button" className={classe} disabled={enviando} onClick={() => setEscolhendo(true)}>
        {rotulo}
      </button>
    ) : (
      <button name="funcionou" value="nao" className={classe} disabled={enviando}>
        {rotulo}
      </button>
    );

  return (
    <form action={enviar} className={estilos.funcionou} aria-label={`Funcionou na loja? ${titulo}`}>
      <input type="hidden" name="cupomId" value={id} />
      {lojas.length === 1 && <input type="hidden" name="loja" value={lojas[0]!.id} />}
      <p ref={resposta} tabIndex={-1} role="status">
        {situacao ? RESPOSTAS[situacao] : <strong>Funcionou na loja?</strong>}
      </p>
      {escolhendo ? (
        <>
          <label htmlFor={`loja-${id}`}>Em qual loja recusaram?</label>
          <select ref={lista} id={`loja-${id}`} name="loja">
            <option value="">Não lembro</option>
            {lojas.map((loja) => (
              <option key={loja.id} value={loja.id}>
                {loja.nome}
              </option>
            ))}
          </select>
          <div className={estilos.respostas}>
            <button name="funcionou" value="nao" className="botao" disabled={enviando}>
              {enviando ? "Aguarde…" : "Avisar recusa"}
            </button>
            <button type="button" className="botao-de-texto" onClick={() => setEscolhendo(false)}>
              Cancelar
            </button>
          </div>
        </>
      ) : (
        <div className={estilos.respostas}>
          {situacao === null && (
            <>
              <button name="funcionou" value="sim" className="botao botao-secundario" disabled={enviando}>
                Sim
              </button>
              {recusar("Não, a loja recusou", "botao botao-secundario")}
            </>
          )}
          {situacao === "sim" && recusar("Na verdade, a loja recusou", "botao-de-texto")}
          {situacao === "nao" && (
            <button name="funcionou" value="sim" className="botao-de-texto" disabled={enviando}>
              Na verdade, funcionou
            </button>
          )}
        </div>
      )}
      <p role="status" className="erro">
        {falha}
      </p>
    </form>
  );
}
