import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import { formatarCentavos, formatarData, formatarDataEHora } from "@/comum/formatar";
import { listarCupons, listarUsos, separarCodigo } from "@/cupons/cupons";
import estilos from "./cupons.module.css";

export const metadata: Metadata = { title: "Meus cupons" };

export default async function PaginaDeCupons() {
  const contexto = await exigirPapel("colaborador");
  const [cupons, { usos, total }] = await Promise.all([listarCupons(contexto), listarUsos(contexto)]);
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
      <section className={estilos.economia} aria-labelledby="economia">
        <h2 id="economia">Quanto você economizou</h2>
        <p className={estilos.total}>{formatarCentavos(total)}</p>
        <p className={estilos.nota}>
          {usos.length === 0
            ? "O valor aparece aqui depois que você usar um cupom."
            : "Soma dos cupons usados, com os valores que as lojas informaram."}
        </p>
        <ul className={estilos.usos}>
          {usos.map(({ id, usadoEm, titulo, marca, loja, economia }) => (
            <li key={id}>
              <div>
                <h3>{titulo}</h3>
                <p>{marca}</p>
                <p className={estilos.nota}>
                  {loja}, em {formatarData(usadoEm)}
                </p>
              </div>
              <p className={estilos.valor}>{formatarCentavos(economia)}</p>
            </li>
          ))}
        </ul>
      </section>
      <Link href="/clube">Ver promoções</Link>
    </main>
  );
}
