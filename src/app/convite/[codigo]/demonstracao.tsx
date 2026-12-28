"use client";

import { useActionState } from "react";
import { entrarComo } from "@/app/entrar/acoes";

/** Na demonstração ninguém digita CPF nem e-mail: a visita segue com uma conta fictícia que ainda não usou o clube. */
export function ConviteDeDemonstracao({ empresa }: { empresa: string }) {
  const [falhou, entrar, entrando] = useActionState(entrarComo, false);
  return (
    <form action={entrar} className="formulario">
      <input type="hidden" name="perfil" value="funcionario-carla" />
      <h1>Entrar no clube da {empresa}</h1>
      <p>No uso real, a pessoa digita aqui o CPF e um e-mail dela e recebe um código. Na demonstração, siga com uma conta fictícia.</p>
      <button className="botao" disabled={entrando}>
        {entrando ? "Entrando…" : "Continuar como Carla"}
      </button>
      <p role="status" className={falhou ? "erro" : undefined}>
        {falhou && "Não deu para entrar agora. Tente de novo."}
      </p>
    </form>
  );
}
