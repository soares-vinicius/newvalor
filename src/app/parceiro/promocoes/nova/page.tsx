import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { emDemonstracao } from "@/config/demonstracao";
import { listarLojas } from "@/lojas/lojas";
import { enviar } from "../acoes";
import { FormularioDePromocao } from "../formulario";
import estilos from "../promocoes.module.css";

export const metadata: Metadata = { title: "Criar promoção" };

export default async function PaginaDePromocaoNova() {
  const lojas = await listarLojas(await exigirPapel("parceiro"));
  return (
    <Moldura papel="parceiro" atual="promocoes" estreita>
      <h1>Criar promoção</h1>
      {lojas.length === 0 ? (
        <>
          <p>Antes, cadastre pelo menos uma loja. É ela que diz em que cidade a promoção vale.</p>
          <p className={estilos.voltar}>
            <Link href="/parceiro" className="link">
              Cadastrar loja
            </Link>
          </p>
        </>
      ) : (
        <>
          <p>Nossa equipe confere a promoção antes de ela aparecer para as pessoas.</p>
          <div className={`cartao ${estilos.quadro}`}>
            <FormularioDePromocao lojas={lojas} comCashback={emDemonstracao()} acao={enviar} />
          </div>
          <p className={estilos.voltar}>
            <Link href="/parceiro/promocoes" className="link">
              Voltar para as promoções
            </Link>
          </p>
        </>
      )}
    </Moldura>
  );
}
