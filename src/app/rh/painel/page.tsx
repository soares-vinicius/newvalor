import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import { formatarCentavos, formatarMes } from "@/comum/formatar";
import { nomeDaCategoria } from "@/ofertas/categorias";
import { buscarPainel, type Painel } from "@/relatorio/painel";
import estilos from "./painel.module.css";

export const metadata: Metadata = { title: "Painel" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PaginaDoPainel({ searchParams }: Props) {
  const contexto = await exigirPapel("rh");
  const { mes: pedido } = await searchParams;
  const painel = await buscarPainel(contexto, typeof pedido === "string" ? pedido : undefined);
  return (
    <main className={estilos.pagina}>
      <Cabecalho />
      <h1>Painel</h1>
      {painel.mes ? <Mes {...painel} mes={painel.mes} /> : <p>Os números aparecem aqui depois que o primeiro mês fechar.</p>}
      <Link href="/clube">Voltar ao início</Link>
    </main>
  );
}

function Mes({ meses, mes, adesao, linhas, total }: Painel & { mes: string }) {
  return (
    <>
      <nav aria-label="Meses fechados" className={estilos.meses}>
        {meses.map((fechado) => (
          <Link key={fechado} href={`/rh/painel?mes=${fechado}`} aria-current={fechado === mes ? "page" : undefined}>
            {formatarMes(fechado)}
          </Link>
        ))}
      </nav>

      <section aria-labelledby="adesao">
        <h2 id="adesao">Adesão no fechamento do mês</h2>
        <Adesao adesao={adesao} />
      </section>

      <section aria-labelledby="economia">
        <h2 id="economia">Economia dos funcionários</h2>
        {linhas.length === 0 ? (
          <p>Menos de 10 pessoas usaram cupons neste mês. Para proteger cada uma, o valor não é mostrado.</p>
        ) : (
          <>
            <p className={estilos.numero}>{formatarCentavos(total.economia)}</p>
            <p className={estilos.nota}>
              {total.cupons.toLocaleString("pt-BR")} cupons usados. As lojas informam os valores, que não são conferidos com a nota.
            </p>
            <div role="region" aria-label="Economia por categoria" tabIndex={0} className={estilos.rolagem}>
              <table className={estilos.tabela}>
                <thead>
                  <tr>
                    <th scope="col">Categoria</th>
                    <th scope="col">Pessoas</th>
                    <th scope="col">Cupons</th>
                    <th scope="col">Economia</th>
                  </tr>
                </thead>
                <tbody>
                  {linhas.map(({ categoria, pessoas, cupons, economia }) => (
                    <tr key={categoria}>
                      <th scope="row">{nomeDaCategoria(categoria)}</th>
                      <td>{pessoas.toLocaleString("pt-BR")}</td>
                      <td>{cupons.toLocaleString("pt-BR")}</td>
                      <td>{formatarCentavos(economia)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={estilos.nota}>
              Cada linha reúne pelo menos 10 pessoas. Categorias com menos gente são somadas em “Demais categorias”. Uma pessoa
              pode aparecer em mais de uma linha.
            </p>
          </>
        )}
      </section>
      <p>
        <a href={`/api/relatorio/${mes}`} download className="botao">
          Baixar relatório de {formatarMes(mes)}
        </a>
      </p>
      <p className={estilos.formato}>Arquivo CSV, que abre no Excel e no Google Planilhas.</p>
    </>
  );
}

function Adesao({ adesao }: Pick<Painel, "adesao">) {
  if (!adesao) return <p>A adesão aparece quando a empresa tem pelo menos 10 pessoas cadastradas.</p>;
  const { elegiveis, ativos } = adesao;
  // O texto é o mesmo nos dois casos: dizer qual deles vale já mostraria um grupo pequeno.
  if (ativos === null) {
    return (
      <p>
        A empresa tem {elegiveis.toLocaleString("pt-BR")} pessoas cadastradas. A adesão só aparece quando pelo menos 10
        ativaram a conta e pelo menos 10 ainda não ativaram. Assim, ninguém é identificado.
      </p>
    );
  }
  return (
    <>
      <p className={estilos.numero}>{Math.floor((ativos * 100) / elegiveis)}%</p>
      <p className={estilos.nota}>
        {ativos.toLocaleString("pt-BR")} de {elegiveis.toLocaleString("pt-BR")} pessoas ativaram a conta.
      </p>
    </>
  );
}
