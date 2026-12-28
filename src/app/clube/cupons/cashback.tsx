"use client";

import { useActionState, useEffect, useRef } from "react";
import { formatarCentavos, formatarData } from "@/comum/formatar";
import type { Uso } from "@/cupons/cupons";
import { resgatar } from "./acoes";
import estilos from "./cupons.module.css";

/** Saldo fictício de cashback. Enquanto não houver regra de pagamento, a tela sempre diz que é uma simulação. */
export function Cashback({ saldo, usos }: { saldo: number; usos: Uso[] }) {
  const [resultado, enviar, enviando] = useActionState(resgatar, null);
  // O botão some depois do resgate; o foco vai para o resultado.
  const mensagem = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (resultado) mensagem.current?.focus();
  }, [resultado]);
  return (
    <section className={estilos.cashback} aria-labelledby="cashback">
      <h2 id="cashback">Seu cashback</h2>
      <p className={estilos.saldo}>{formatarCentavos(saldo)}</p>
      <p>
        <strong>É uma simulação:</strong> o saldo é fictício, e nenhum dinheiro é pago.
      </p>
      <form action={enviar}>
        {saldo > 0 && (
          <button className="botao" disabled={enviando}>
            {enviando ? "Aguarde…" : "Simular resgate"}
          </button>
        )}
        <p ref={mensagem} tabIndex={-1} role="status">
          {resultado}
        </p>
      </form>
      <ul className={estilos.usos}>
        {usos
          .filter(({ cashback }) => cashback !== null)
          .map(({ id, titulo, marca, usadoEm, cashback, resgatadoEm }) => (
            <li key={id}>
              <div>
                <h3>{titulo}</h3>
                <p className={estilos.nota}>
                  {marca}, em {formatarData(usadoEm)}
                </p>
                <p className={estilos.nota}>{resgatadoEm ? `Resgatado em ${formatarData(resgatadoEm)}` : "No saldo"}</p>
              </div>
              <p className={estilos.valor}>{formatarCentavos(cashback ?? 0)}</p>
            </li>
          ))}
      </ul>
    </section>
  );
}
