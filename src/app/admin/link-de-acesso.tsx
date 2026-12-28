"use client";

import { Copiar } from "@/app/copiar";
import estilos from "./admin.module.css";

/** Aparece uma vez só: o banco não guarda o endereço. */
export function LinkDeAcesso({ link }: { link?: string | null }) {
  if (!link) return null;
  return (
    <span className={estilos.link}>
      <span>Envie este link só para a pessoa. Ele serve para criar a senha, uma vez só, e vence em 7 dias.</span>
      <code>{link}</code>
      <Copiar texto={link} rotulo="Copiar link" secundario />
    </span>
  );
}
