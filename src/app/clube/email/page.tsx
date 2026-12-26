import type { Metadata } from "next";
import Link from "next/link";
import { exigirColaboradorSemTermos } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import { buscarTroca } from "@/colaboradores/troca-de-email";
import estilos from "../clube.module.css";
import { Resposta } from "./resposta";

export const metadata: Metadata = { title: "Troca de e-mail" };

export default async function PaginaDaTroca() {
  const troca = await buscarTroca(await exigirColaboradorSemTermos());
  return (
    <main className={estilos.pagina}>
      <Cabecalho />
      <h1>Troca de e-mail</h1>
      {troca ? (
        <>
          <p>O RH da sua empresa pediu para trocar o e-mail da sua conta.</p>
          <dl className={estilos.troca}>
            <dt>E-mail atual</dt>
            <dd>{troca.atual}</dd>
            <dt>E-mail novo</dt>
            <dd>{troca.novo}</dd>
          </dl>
          <p>
            Confirme só se o e-mail novo for seu. Quem recebe mensagens nele poderá entrar na sua conta e ver seus cupons
            e onde você comprou.
          </p>
          <p>Ao confirmar, você sai de todos os aparelhos e entra de novo com o e-mail novo.</p>
          <Resposta novo={troca.novo} />
        </>
      ) : (
        <p>Não há nenhum pedido de troca de e-mail.</p>
      )}
      <Link href="/clube">Ver promoções</Link>
    </main>
  );
}
