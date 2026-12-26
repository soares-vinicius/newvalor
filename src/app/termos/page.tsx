import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { obterSessao } from "@/acesso/sessao";
import { Cabecalho } from "@/app/cabecalho";
import { buscarTroca } from "@/colaboradores/troca-de-email";
import { formatarData, formatarDataEHora } from "@/comum/formatar";
import { NOME_PRODUTO } from "@/config/produto";
import { buscarAceite } from "@/termos/aceite";
import { TERMOS, VERSAO_DOS_TERMOS } from "@/termos/texto";
import { aceitar } from "./acoes";
import estilos from "./termos.module.css";

export const metadata: Metadata = { title: "Como usamos seus dados" };

const dataDaVersao = (versao: string) => formatarData(new Date(`${versao}T12:00:00Z`));

export default async function PaginaDosTermos({ searchParams }: { searchParams: Promise<{ mudou?: string }> }) {
  const contexto = await obterSessao(await headers());
  const colaborador = contexto?.papel === "colaborador" ? contexto : null;
  const aceite = colaborador && (await buscarAceite(colaborador));
  const falta = colaborador && !aceite;
  const troca = falta && (await buscarTroca(colaborador));
  const { mudou } = await searchParams;

  return (
    <main className={estilos.pagina}>
      {contexto ? <Cabecalho /> : <p className="nome-do-produto">{NOME_PRODUTO}</p>}
      <h1>Como usamos seus dados</h1>
      {falta && mudou && <p role="alert">O texto mudou enquanto você lia. Confira a versão nova antes de aceitar.</p>}
      {troca && (
        <p>
          O RH pediu para trocar seu e-mail. <Link href="/clube/email">Ver o pedido</Link>
        </p>
      )}
      {falta && <p>Leia antes de começar. Leva um minuto, e você decide se aceita.</p>}
      {TERMOS.map(({ titulo, itens }) => (
        <section key={titulo}>
          <h2>{titulo}</h2>
          <ul>
            {itens.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
      <p className={estilos.nota}>
        Versão de {dataDaVersao(VERSAO_DOS_TERMOS)}. Texto de demonstração, ainda sem revisão jurídica.
      </p>
      {falta && (
        <form action={aceitar}>
          <input type="hidden" name="versao" value={VERSAO_DOS_TERMOS} />
          <button className="botao">Aceitar e ativar minha conta</button>
          <p className={estilos.nota}>Se preferir não aceitar agora, toque em “Sair”, no início da página.</p>
        </form>
      )}
      {aceite && (
        <p>
          Você aceitou a versão de {dataDaVersao(aceite.versao)} em {formatarDataEHora(aceite.em)}.
        </p>
      )}
      {!falta && <Link href={contexto ? "/clube" : "/"}>Voltar ao início</Link>}
    </main>
  );
}
