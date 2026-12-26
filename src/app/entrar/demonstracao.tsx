"use client";

import { useActionState } from "react";
import { PERFIS } from "@/config/demonstracao";
import { entrarComo } from "./acoes";
import estilos from "./entrar.module.css";

export function EscolhaDePerfil({ autorizacao }: { autorizacao: string }) {
  const [falhou, entrar, entrando] = useActionState(entrarComo, false);
  return (
    <form action={entrar} className="formulario">
      <input type="hidden" name="autorizacao" value={autorizacao} />
      <h1>Escolha um perfil</h1>
      <p>Entre sem senha e sem código. Para trocar de perfil, toque em Sair.</p>
      <p role="status" className={falhou ? "erro" : undefined}>
        {entrando ? "Entrando…" : falhou && "Não deu para entrar agora. Tente de novo."}
      </p>
      <div className={estilos.perfis}>
        {PERFIS.map(({ id, nome, texto }) => (
          <button key={id} name="perfil" value={id} disabled={entrando} className={estilos.perfil}>
            <strong>{nome}</strong> {texto}
          </button>
        ))}
      </div>
    </form>
  );
}
