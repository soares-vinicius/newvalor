import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { listarPedidos } from "@/pedidos/pedidos";
import { buscarPerfil } from "@/perfil/perfil";
import { endereco } from "../endereco";
import { retirar } from "./acoes";
import { FormularioDePedido } from "./formulario";
import estilos from "./pedir-loja.module.css";

export const metadata: Metadata = { title: "Quero esta loja aqui" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PaginaDePedirLoja({ searchParams }: Props) {
  const contexto = await exigirPapel("colaborador");
  const { nome, cidade } = await searchParams;
  const [pedidos, perfil] = await Promise.all([listarPedidos(contexto), buscarPerfil(contexto)]);
  const inicio = {
    nome: typeof nome === "string" ? nome : "",
    cidade: typeof cidade === "string" ? cidade : (perfil?.dados.cidade ?? ""),
  };
  return (
    <Moldura papel="colaborador" atual="promocoes" estreita>
      <h1>Quero esta loja aqui</h1>
      <p>Diga que loja falta no clube. Nossa equipe procura primeiro as mais pedidas.</p>
      <section className={`cartao ${estilos.secao}`}>
        <FormularioDePedido inicio={inicio} />
        <p className="ajuda">A equipe vê quantas pessoas pediram, não quem pediu. Sua empresa não vê seus pedidos.</p>
      </section>
      {pedidos.length > 0 && (
        <section aria-labelledby="pedidos" className={estilos.secao}>
          <h2 id="pedidos" className="titulo-da-secao">
            Seus pedidos
          </h2>
          <ul className="cartoes">
            {pedidos.map(({ id, nome: loja, cidade: onde, noClube }) => (
              <li key={id} className="cartao">
                <h3 className={estilos.nome}>{loja}</h3>
                <p>{onde}</p>
                {noClube && (
                  <p>
                    <span className="etiqueta etiqueta-ativa">Já está no clube</span>{" "}
                    <Link href={endereco({ busca: loja })} className="link">
                      Ver promoções
                    </Link>
                  </p>
                )}
                <form action={retirar}>
                  <input type="hidden" name="pedidoId" value={id} />
                  <button className="botao-de-texto" aria-label={`Retirar pedido: ${loja}, ${onde}`}>
                    Retirar pedido
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className={estilos.secao}>
        <Link href="/clube" className="link">
          Ver todas as promoções
        </Link>
      </p>
    </Moldura>
  );
}
