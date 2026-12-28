import type { Metadata } from "next";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { TAMANHO_DA_PERGUNTA } from "@/pergunta/responder";
import { Conversa } from "./conversa";
import estilos from "./perguntar.module.css";

export const metadata: Metadata = { title: "Assistente" };

export default async function PaginaDePerguntar() {
  const { papel, usuarioId } = await exigirPapel("colaborador");
  return (
    <Moldura papel={papel} atual="assistente">
      <h1>Assistente</h1>
      <p className={estilos.abertura}>Diga o que procura, onde e até quanto quer pagar.</p>
      <Conversa pessoa={usuarioId} tamanho={TAMANHO_DA_PERGUNTA} />
    </Moldura>
  );
}
