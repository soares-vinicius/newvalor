import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import { formatarDataEHora } from "@/comum/formatar";
import { listarCupons, separarCodigo } from "@/cupons/cupons";
import estilos from "./cupons.module.css";

export const metadata: Metadata = { title: "Meus cupons" };

export default async function PaginaDeCupons() {
  const cupons = await listarCupons(await exigirPapel("colaborador"));
  return (
    <main className={estilos.pagina}>
      <Cabecalho />
      <h1>Meus cupons</h1>
      <p>{cupons.length === 0 ? "Você não tem cupom para usar agora." : "Mostre o código a quem atende no caixa."}</p>
      <ul className={estilos.cupons}>
        {cupons.map(({ id, codigo, expiraEm, titulo, marca, desconto, lojas }) => (
          <li key={id}>
            <h2>{titulo}</h2>
            <p>
              {marca}, {desconto}% de desconto
            </p>
            <p className={estilos.codigo}>{separarCodigo(codigo)}</p>
            <p>Use até {formatarDataEHora(expiraEm)}</p>
            <details>
              <summary>{lojas.length === 1 ? "Onde usar: 1 loja" : `Onde usar: ${lojas.length} lojas`}</summary>
              <ul className={estilos.lojas}>
                {lojas.map((loja) => (
                  <li key={loja}>{loja}</li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ul>
      <Link href="/clube">Ver promoções</Link>
    </main>
  );
}
