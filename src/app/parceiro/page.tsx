import type { Metadata } from "next";
import { exigirPapel } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import { listarLojas } from "@/lojas/lojas";
import { buscarNomeDaMarca } from "@/marcas/marcas";
import { LojasDaMarca } from "./lojas";
import estilos from "./parceiro.module.css";

export const metadata: Metadata = { title: "Parceiro" };

export default async function PaginaDoParceiro() {
  const contexto = await exigirPapel("parceiro");
  const [marca, lojas] = await Promise.all([buscarNomeDaMarca(contexto), listarLojas(contexto)]);
  return (
    <main className={estilos.pagina}>
      <Cabecalho />
      <h1>{marca}</h1>
      <p>Cadastre as lojas que vão aceitar os cupons. A criação de promoções está em construção.</p>
      <LojasDaMarca lojas={lojas} />
    </main>
  );
}
