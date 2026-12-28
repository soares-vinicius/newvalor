import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { formatarCentavos, formatarMes } from "@/comum/formatar";
import { nomeDaCategoria } from "@/ofertas/categorias";
import { buscarPainel, type Painel } from "@/relatorio/painel";
import { calcularRetorno } from "@/relatorio/retorno";
import estilos from "./painel.module.css";

export const metadata: Metadata = { title: "Painel" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PaginaDoPainel({ searchParams }: Props) {
  const contexto = await exigirPapel("rh");
  const { mes: pedido } = await searchParams;
  const painel = await buscarPainel(contexto, typeof pedido === "string" ? pedido : undefined);
  return (
    <Moldura papel="rh" atual="painel">
      <h1>Painel</h1>
      {painel.mes ? <Mes {...painel} mes={painel.mes} /> : <p>Os números aparecem aqui depois que o primeiro mês fechar.</p>}
    </Moldura>
  );
}

function Mes({ meses, mes, adesao, custo, linhas, total }: Painel & { mes: string }) {
  const maior = Math.max(...linhas.map(({ economia }) => economia), 1);
  return (
    <>
      <nav aria-label="Meses fechados" className={estilos.meses}>
        {meses.map((fechado) => (
          <Link key={fechado} href={`/rh/painel?mes=${fechado}`} aria-current={fechado === mes ? "page" : undefined}>
            {formatarMes(fechado)}
          </Link>
        ))}
      </nav>

      <div className={estilos.numeros}>
        <section aria-labelledby="adesao" className="cartao">
          <h2 id="adesao">Adesão no fechamento do mês</h2>
          <Adesao adesao={adesao} />
        </section>
        {linhas.length > 0 && (
          <>
            <section aria-labelledby="total" className="cartao">
              <h2 id="total">Economia total</h2>
              <p className={estilos.numero}>{formatarCentavos(total.economia)}</p>
              <p className={estilos.nota}>
                As lojas informam os valores, que não são conferidos com a nota. Cashback, brinde, frete grátis e outras vantagens
                que não baixam o preço contam como cupom usado, mas não somam aqui.
              </p>
            </section>
            <section aria-labelledby="cupons" className="cartao">
              <h2 id="cupons">Cupons usados</h2>
              <p className={estilos.numero}>{total.cupons.toLocaleString("pt-BR")}</p>
              <p className={estilos.nota}>Validados no caixa durante o mês.</p>
            </section>
          </>
        )}
      </div>

      {adesao && <Retorno elegiveis={adesao.elegiveis} painel={{ custo, linhas, total }} />}

      <section aria-labelledby="economia" className={`cartao ${estilos.economia}`}>
        <h2 id="economia">Economia dos funcionários</h2>
        {linhas.length === 0 ? (
          <p>Menos de 10 pessoas usaram cupons neste mês. Para proteger cada uma, o valor não é mostrado.</p>
        ) : (
          <>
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
                      <td>
                        {formatarCentavos(economia)}
                        <span className={estilos.barra} aria-hidden="true">
                          <span style={{ width: `${(economia * 100) / maior}%` }} />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className={estilos.nota}>
              Cada linha reúne pelo menos 10 pessoas. Categorias com menos gente são somadas em “Demais categorias”. Uma pessoa
              pode aparecer em mais de uma linha. O uso dos familiares soma com o do funcionário, e juntos contam como uma pessoa.
            </p>
          </>
        )}
      </section>
      <p className={estilos.botoes}>
        <a href={`/api/relatorio/${mes}`} download className="botao">
          Baixar relatório de {formatarMes(mes)}
        </a>
        <Link href="/rh/divulgar" className="botao botao-secundario">
          Divulgar o clube
        </Link>
      </p>
      <p className={estilos.formato}>Arquivo CSV, que abre no Excel e no Google Planilhas.</p>
    </>
  );
}

function Retorno({ elegiveis, painel }: { elegiveis: number; painel: Pick<Painel, "custo" | "linhas" | "total"> }) {
  const retorno = calcularRetorno(painel);
  return (
    <section aria-labelledby="retorno" className={`cartao ${estilos.retorno}`}>
      <h2 id="retorno">Retorno do clube</h2>
      {retorno ? (
        <>
          <p className={estilos.frase}>
            Para cada R$ 1,00 pago, a equipe economizou <strong>{formatarCentavos(retorno.porReal)}</strong>.
          </p>
          <p>
            A empresa pagou {formatarCentavos(retorno.custo)} por {elegiveis.toLocaleString("pt-BR")} pessoas cadastradas, e a
            equipe economizou {formatarCentavos(retorno.economia)}.
          </p>
          <p className={estilos.nota}>
            É uma estimativa: quem informa a economia é a loja, e o valor não é conferido com a nota.
          </p>
        </>
      ) : painel.custo ? (
        <p>O retorno aparece quando pelo menos 10 pessoas usam cupons no mês.</p>
      ) : (
        <p>Falta o valor que a empresa paga. Peça à equipe do clube para informar; o retorno aparece no fechamento seguinte.</p>
      )}
    </section>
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
      <span className={estilos.barra} aria-hidden="true">
        <span style={{ width: `${(ativos * 100) / elegiveis}%` }} />
      </span>
      <p className={estilos.nota}>
        {ativos.toLocaleString("pt-BR")} de {elegiveis.toLocaleString("pt-BR")} pessoas ativaram a conta.
      </p>
    </>
  );
}
