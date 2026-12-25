import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import { listarLojas } from "@/lojas/lojas";
import comuns from "../../parceiro.module.css";
import { FormularioDePromocao } from "../formulario";
import estilos from "../promocoes.module.css";

export const metadata: Metadata = { title: "Criar promoção" };

export default async function PaginaDePromocaoNova() {
  const lojas = await listarLojas(await exigirPapel("parceiro"));
  return (
    <main className={comuns.pagina}>
      <Cabecalho />
      <h1>Criar promoção</h1>
      {lojas.length === 0 ? (
        <>
          <p>Antes, cadastre pelo menos uma loja. É ela que diz em que cidade a promoção vale.</p>
          <p className={estilos.voltar}>
            <Link href="/parceiro">Cadastrar loja</Link>
          </p>
        </>
      ) : (
        <>
          <p>Nossa equipe confere a promoção antes de ela aparecer para as pessoas.</p>
          <FormularioDePromocao lojas={lojas} />
          <p className={estilos.voltar}>
            <Link href="/parceiro/promocoes">Voltar para as promoções</Link>
          </p>
        </>
      )}
    </main>
  );
}
