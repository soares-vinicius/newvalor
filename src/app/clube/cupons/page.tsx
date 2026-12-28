import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { SeloDaMarca } from "@/app/foto";
import { Moldura } from "@/app/moldura";
import { QrCode } from "@/app/qr-code";
import { formatarCentavos, formatarData, formatarDataEHora } from "@/comum/formatar";
import { listarCupons, listarUsos, separarCodigo } from "@/cupons/cupons";
import { variavel } from "@/config/ambiente";
import { descreverVantagem } from "@/ofertas/vantagem";
import { CopiarCodigo } from "./copiar";
import estilos from "./cupons.module.css";

export const metadata: Metadata = { title: "Meus cupons" };

export default async function PaginaDeCupons() {
  const contexto = await exigirPapel("colaborador");
  const [cupons, { usos, total }] = await Promise.all([listarCupons(contexto), listarUsos(contexto)]);
  return (
    <Moldura papel="colaborador" atual="cupons">
      <h1>Meus cupons</h1>
      <p>{cupons.length === 0 ? "Você não tem cupom para usar agora." : "Mostre o código a quem atende no caixa."}</p>
      <ul className={estilos.cupons}>
        {cupons.map(({ id, forma, codigo, expiraEm, titulo, marca, lojas, ...vantagem }) => (
          <li key={id}>
            <div className={estilos.promocao}>
              <SeloDaMarca marca={marca} />
              <div>
                <h2>{titulo}</h2>
                <p>
                  {marca}, {descreverVantagem(vantagem)}
                </p>
              </div>
            </div>
            {forma === "cupom" ? (
              <>
                <p className={estilos.codigo}>{separarCodigo(codigo)}</p>
                {/* O que vem depois do # não sai do navegador: o código não fica gravado nos registros do servidor. */}
                <QrCode texto={`${variavel("SITE_URL")}/loja#cupom=${codigo}`} rotulo={`QR code do cupom: ${titulo}`} />
                <CopiarCodigo codigo={separarCodigo(codigo)} titulo={titulo} />
              </>
            ) : (
              <>
                <p className={`${estilos.codigo} ${estilos.daMarca}`}>{codigo}</p>
                <CopiarCodigo codigo={codigo} titulo={titulo} />
                <p>Código promocional da marca. Informe na hora da compra.</p>
              </>
            )}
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
        <div className={estilos.resumo}>
          <h2 id="economia">Quanto você economizou</h2>
          <p className={estilos.total}>{formatarCentavos(total)}</p>
          <p>
            {usos.length === 0
              ? "O valor aparece aqui depois que você usar um cupom."
              : "Soma dos descontos em reais e em porcentagem, com os valores que as lojas informaram. Brindes e outras vantagens não entram na soma."}
          </p>
        </div>
        {usos.length > 0 && (
          <ul className={`cartao ${estilos.usos}`}>
            {usos.map(({ id, usadoEm, titulo, marca, loja, economia }) => (
              <li key={id}>
                <div>
                  <h3>{titulo}</h3>
                  <p>{marca}</p>
                  <p className={estilos.nota}>
                    {loja}, em {formatarData(usadoEm)}
                  </p>
                </div>
                <p className={economia === null ? estilos.nota : estilos.valor}>
                  {economia === null ? "Sem valor em reais" : formatarCentavos(economia)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Link href="/clube" className="link">
        Ver promoções
      </Link>
    </Moldura>
  );
}
