import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { SeloDaMarca } from "@/app/foto";
import { Moldura } from "@/app/moldura";
import { QrCode } from "@/app/qr-code";
import { formatarCentavos, formatarData, formatarDataEHora } from "@/comum/formatar";
import { listarCupons, listarUsos, separarCodigo } from "@/cupons/cupons";
import { listarAAvaliar, listarARepor } from "@/cupons/avaliar";
import { variavel } from "@/config/ambiente";
import { BotaoDeCupom } from "../[id]/gerar";
import { descreverVantagem } from "@/ofertas/vantagem";
import { CopiarCodigo } from "./copiar";
import { Cashback } from "./cashback";
import { Funcionou } from "./funcionou";
import estilos from "./cupons.module.css";

export const metadata: Metadata = { title: "Carteira" };

export default async function PaginaDeCupons() {
  const contexto = await exigirPapel("colaborador");
  const [cupons, { usos, total, saldo }, aAvaliar, aRepor] = await Promise.all([
    listarCupons(contexto),
    listarUsos(contexto),
    listarAAvaliar(contexto),
    listarARepor(contexto),
  ]);
  const vencidos = aAvaliar.filter(({ vencido, conferida }) => vencido && !conferida);
  return (
    <Moldura papel="colaborador" atual="cupons">
      <h1>Carteira</h1>
      <p>{cupons.length === 0 ? "Você não tem cupom para usar agora." : "Mostre o código a quem atende no caixa."}</p>
      {aRepor.length > 0 && (
        <section aria-labelledby="repor">
          <h2 id="repor" className={estilos.secao}>
            Outro cupom para você
          </h2>
          <ul className={estilos.cupons}>
            {aRepor.map(({ ofertaId, titulo, marca }) => (
              <li key={ofertaId}>
                <h3>{titulo}</h3>
                <p>A loja recusou seu cupom. Já conferimos com {marca}, e você pode pegar outro.</p>
                <BotaoDeCupom ofertaId={ofertaId} forma="cupom" rotulo="Pegar outro cupom" />
              </li>
            ))}
          </ul>
        </section>
      )}
      <ul className={estilos.cupons}>
        {cupons.map(({ id, forma, codigo, expiraEm, titulo, marca, lojas, suspensa, ...vantagem }) => (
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
            {suspensa && (
              <p className={estilos.alerta}>
                Lojas recusaram cupons desta promoção, e estamos conferindo. Ligue antes de ir ou espere uns dias.
              </p>
            )}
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
            {aAvaliar
              .filter((cupom) => cupom.id === id)
              .map((cupom) => (
                <Funcionou key={id} cupom={cupom} />
              ))}
          </li>
        ))}
      </ul>
      {vencidos.length > 0 && (
        <section aria-labelledby="vencidos">
          <h2 id="vencidos" className={estilos.secao}>
            Venceram nos últimos 7 dias
          </h2>
          <p>Se a loja recusou, avise. Conferimos com ela, e a promoção que falha sai do ar.</p>
          <ul className={estilos.cupons}>
            {vencidos.map((cupom) => (
              <li key={cupom.id}>
                <h3>{cupom.titulo}</h3>
                <p>{cupom.marca}</p>
                <Funcionou cupom={cupom} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {usos.some(({ cashback }) => cashback !== null) && <Cashback saldo={saldo} usos={usos} />}
      <section className={estilos.economia} aria-labelledby="economia">
        <div className={estilos.resumo}>
          <h2 id="economia">Quanto você economizou</h2>
          <p className={estilos.total}>{formatarCentavos(total)}</p>
          <p>
            {usos.length === 0
              ? "O valor aparece aqui depois que você usar um cupom."
              : "Soma dos descontos em reais e em porcentagem, com os valores que as lojas informaram. Cashback, brindes e outras vantagens não entram na soma."}
          </p>
        </div>
        {usos.length > 0 && (
          <ul className={`cartao ${estilos.usos}`}>
            {usos.map(({ id, usadoEm, titulo, marca, loja, economia, cashback }) => (
              <li key={id}>
                <div>
                  <h3>{titulo}</h3>
                  <p>{marca}</p>
                  <p className={estilos.nota}>
                    {loja}, em {formatarData(usadoEm)}
                  </p>
                </div>
                <p className={economia === null ? estilos.nota : estilos.valor}>
                  {economia !== null
                    ? formatarCentavos(economia)
                    : cashback !== null
                      ? `${formatarCentavos(cashback)} de cashback`
                      : "Sem valor em reais"}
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
