import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { listarLojas } from "@/lojas/lojas";
import { buscarNomeDaMarca } from "@/marcas/marcas";
import { LojasDaMarca } from "./lojas";
import estilos from "./parceiro.module.css";

export const metadata: Metadata = { title: "Lojas" };

export default async function PaginaDoParceiro() {
  const contexto = await exigirPapel("parceiro");
  const [marca, lojas] = await Promise.all([buscarNomeDaMarca(contexto), listarLojas(contexto)]);
  return (
    <Moldura papel="parceiro" atual="lojas">
      <h1>{marca}</h1>
      <p>Cadastre as lojas que vão aceitar os cupons. Depois, crie suas promoções.</p>
      <p className={estilos.caixa}>
        No caixa, os cupons são validados na página <Link href="/loja" className="link">Validar cupom</Link>, com o código da loja.
      </p>
      <LojasDaMarca lojas={lojas} />
    </Moldura>
  );
}
