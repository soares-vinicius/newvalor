"use client";

import { useActionState } from "react";
import { entrarComo } from "@/app/entrar/acoes";

const CONTAS = {
  funcionario: { perfil: "funcionario-carla", nome: "Carla" },
  familiar: { perfil: "familiar-davi", nome: "Davi" },
};

/** Na demonstração ninguém digita CPF nem e-mail: a visita segue com uma conta fictícia. */
export function ConviteDeDemonstracao({ empresa, tipo }: { empresa: string; tipo: keyof typeof CONTAS }) {
  const { perfil, nome } = CONTAS[tipo];
  const [falhou, entrar, entrando] = useActionState(entrarComo, false);
  return (
    <form action={entrar} className="formulario">
      <input type="hidden" name="perfil" value={perfil} />
      <h1>Entrar no clube da {empresa}</h1>
      <p>No uso real, a pessoa digita aqui o CPF e um e-mail dela e recebe um código. Na demonstração, siga com uma conta fictícia.</p>
      <button className="botao" disabled={entrando}>
        {entrando ? "Entrando…" : `Continuar como ${nome}`}
      </button>
      <p role="status" className={falhou ? "erro" : undefined}>
        {falhou && "Não deu para entrar agora. Tente de novo."}
      </p>
    </form>
  );
}
