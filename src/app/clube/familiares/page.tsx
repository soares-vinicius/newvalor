import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { Copiar } from "@/app/copiar";
import { Moldura } from "@/app/moldura";
import { formatarDataEHora } from "@/comum/formatar";
import { emDemonstracao } from "@/config/demonstracao";
import { NOME_PRODUTO } from "@/config/produto";
import { FAMILIARES_POR_PESSOA, listarFamiliares, type Familiar } from "@/familiares/familiares";
import estilos from "./familiares.module.css";
import { Convidar, Remover } from "./formularios";

export const metadata: Metadata = { title: "Familiares" };

const mensagem = (endereco: string) =>
  `Oi! Você pode usar os descontos do meu clube, a ${NOME_PRODUTO}. O convite é só para você e vale por 7 dias: ${endereco}`;

export default async function PaginaDeFamiliares() {
  const contexto = await exigirPapel("colaborador");
  if (contexto.familiar) notFound();
  const familiares = await listarFamiliares(contexto);
  const livres = FAMILIARES_POR_PESSOA - familiares.length;
  return (
    <Moldura papel="colaborador" atual="perfil" estreita>
      <h1>Familiares</h1>
      <p>
        Convide até {FAMILIARES_POR_PESSOA} pessoas da sua família, com 18 anos ou mais. Cada uma tem a própria conta, os próprios
        cupons e os próprios limites.
      </p>
      <section aria-labelledby="convidar" className={`cartao ${estilos.secao}`}>
        <h2 id="convidar" className="titulo-da-secao">
          Convidar
        </h2>
        {emDemonstracao() && <p className="ajuda">Na demonstração, use um nome inventado: outras visitas entram nesta mesma conta.</p>}
        {/* Fica montado mesmo sem vaga: o aviso do último convite precisa continuar na tela. */}
        <Convidar />
        <p className="ajuda">
          {livres === 0
            ? "Sem vaga agora. Remova alguém da lista para convidar outra pessoa."
            : livres === 1
              ? "Você ainda pode convidar 1 pessoa."
              : `Você ainda pode convidar ${livres} pessoas.`}
        </p>
      </section>
      {familiares.length > 0 && (
        <section aria-labelledby="familiares" className={estilos.secao}>
          <h2 id="familiares" className="titulo-da-secao">
            Sua lista
          </h2>
          <ul className={estilos.lista}>
            {familiares.map((familiar) => (
              <li key={familiar.id} className="cartao">
                <h3>{familiar.apelido}</h3>
                <Situacao {...familiar} />
                <Remover id={familiar.id} apelido={familiar.apelido} entrou={!familiar.convite} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-labelledby="privacidade" className={estilos.secao}>
        <h2 id="privacidade" className="titulo-da-secao">
          Quem vê o quê
        </h2>
        <p>
          Você não vê os cupons nem o e-mail dos seus familiares, e eles não veem os seus. O RH não vê quem você convidou. Se você sair
          da empresa, eles também perdem o acesso.
        </p>
      </section>
      <p className={estilos.secao}>
        <Link href="/perfil" className="link">
          Voltar ao perfil
        </Link>
      </p>
    </Moldura>
  );
}

function Situacao({ convite }: Pick<Familiar, "convite">) {
  if (!convite) return <span className="etiqueta etiqueta-ativa">Já entrou</span>;
  if (convite.vencido) return <p>O convite venceu. Cancele e crie outro.</p>;
  return (
    <>
      <p>O convite serve para uma pessoa e vale até {formatarDataEHora(convite.expiraEm)}.</p>
      <p className={estilos.endereco}>{convite.endereco}</p>
      <div className={estilos.botoes}>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(mensagem(convite.endereco))}`}
          target="_blank"
          rel="noreferrer"
          className="botao"
        >
          Enviar pelo WhatsApp
        </a>
        <Copiar texto={convite.endereco} rotulo="Copiar endereço" secundario />
      </div>
    </>
  );
}
