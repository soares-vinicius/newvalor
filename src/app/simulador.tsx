"use client";

import { useId, useState } from "react";
import { formatarCentavos } from "@/comum/formatar";
import estilos from "./page.module.css";

/** Só multiplica o que a pessoa escolhe: ainda não há dado real que sustente uma previsão. */
export function Simulador() {
  const [pessoas, mudarPessoas] = useState(200);
  const [cupons, mudarCupons] = useState(2);
  const [centavos, mudarCentavos] = useState(1500);
  const porPessoa = cupons * centavos;
  return (
    <div className={`cartao ${estilos.simulador}`}>
      <div>
        <Controle rotulo="Colaboradores" valor={pessoas} mudar={mudarPessoas} min={20} max={2000} passo={20} texto={pessoas.toLocaleString("pt-BR")} />
        <Controle rotulo="Cupons usados por pessoa, por mês" valor={cupons} mudar={mudarCupons} min={1} max={8} passo={1} texto={String(cupons)} />
        <Controle rotulo="Economia em cada cupom" valor={centavos} mudar={mudarCentavos} min={500} max={5000} passo={500} texto={formatarCentavos(centavos)} />
      </div>
      <div className={estilos.resultado} role="status">
        <p>
          Economia da equipe em um ano <strong>{formatarCentavos(pessoas * porPessoa * 12)}</strong>
        </p>
        <p>
          Por colaborador, por mês <strong>{formatarCentavos(porPessoa)}</strong>
        </p>
        <p>É uma conta com os valores que você escolheu, não uma promessa.</p>
      </div>
    </div>
  );
}

type Props = { rotulo: string; valor: number; mudar: (valor: number) => void; min: number; max: number; passo: number; texto: string };

function Controle({ rotulo, valor, mudar, min, max, passo, texto }: Props) {
  const id = useId();
  return (
    <div className={estilos.controle}>
      <label htmlFor={id}>{rotulo}</label>
      <span aria-hidden="true">{texto}</span>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={passo}
        value={valor}
        aria-valuetext={texto}
        onChange={({ target }) => mudar(Number(target.value))}
      />
    </div>
  );
}
