import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPessoaDeEmpresa } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import { Icone, type NomeDoIcone } from "@/app/icone";
import { formatarData } from "@/comum/formatar";
import { listarCupons } from "@/cupons/cupons";
import { buscarCondicoes, type LojaDaOferta } from "@/ofertas/buscar";
import { BotaoDeCupom } from "./gerar";
import estilos from "./condicoes.module.css";

export const metadata: Metadata = { title: "Regras da promoção" };

/** Com mais lojas que isto, o resto fica recolhido para as regras caberem na tela. */
const LOJAS_VISIVEIS = 3;

export default async function PaginaDaPromocao({ params }: { params: Promise<{ id: string }> }) {
  const contexto = await exigirPessoaDeEmpresa();
  const oferta = await buscarCondicoes(contexto, (await params).id);
  if (!oferta) notFound();
  const aberto = contexto.papel === "colaborador" && (await listarCupons(contexto)).some(({ ofertaId }) => ofertaId === oferta.id);
  const visiveis = oferta.lojas.slice(0, LOJAS_VISIVEIS);
  const outras = oferta.lojas.slice(LOJAS_VISIVEIS);
  return (
    <main className={estilos.pagina}>
      <Cabecalho />
      <h1>{oferta.titulo}</h1>
      <p>{oferta.marca}</p>
      <dl className={estilos.regras}>
        <div>
          <Rotulo icone="promocoes">Desconto</Rotulo>
          <dd className={estilos.desconto}>{oferta.desconto}%</dd>
        </div>
        <div>
          <Rotulo icone="validade">Vale até</Rotulo>
          <dd>{formatarData(oferta.fim)}</dd>
        </div>
        <div>
          <Rotulo icone="limite">Limite</Rotulo>
          <dd>{oferta.limitePorPessoa === 1 ? "1 uso por pessoa" : `${oferta.limitePorPessoa} usos por pessoa`}</dd>
        </div>
        <div>
          <Rotulo icone="local">{oferta.lojas.length === 1 ? "Loja" : "Lojas"}</Rotulo>
          <dd>
            <Lojas lojas={visiveis} />
            {outras.length > 0 && (
              <details>
                <summary>{outras.length === 1 ? "Mais 1 loja" : `Mais ${outras.length} lojas`}</summary>
                <Lojas lojas={outras} />
              </details>
            )}
          </dd>
        </div>
      </dl>
      {contexto.papel === "colaborador" &&
        (aberto ? (
          <p>
            <Link href="/clube/cupons" className={`botao ${estilos.acao}`}>
              Ver meu cupom
            </Link>
          </p>
        ) : (
          <BotaoDeCupom ofertaId={oferta.id} />
        ))}
      {contexto.papel === "rh" && <p>Só os funcionários geram cupons.</p>}
      <p className={estilos.voltar}>
        <Link href="/clube">Ver todas as promoções</Link>
      </p>
    </main>
  );
}

function Rotulo({ icone, children }: { icone: NomeDoIcone; children: string }) {
  return (
    <dt>
      <Icone nome={icone} />
      {children}
    </dt>
  );
}

function Lojas({ lojas }: { lojas: LojaDaOferta[] }) {
  return (
    <ul>
      {lojas.map(({ id, nome, cidade }) => (
        <li key={id}>
          {nome}, {cidade}
        </li>
      ))}
    </ul>
  );
}
