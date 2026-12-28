import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { obterSessao } from "@/acesso/sessao";
import { Moldura, TopoPublico } from "@/app/moldura";
import { buscarTroca } from "@/colaboradores/troca-de-email";
import { formatarData, formatarDataEHora } from "@/comum/formatar";
import { buscarAceite } from "@/termos/aceite";
import { TERMOS, TERMOS_DO_FAMILIAR, VERSAO_DOS_TERMOS } from "@/termos/texto";
import { aceitar } from "./acoes";
import estilos from "./termos.module.css";

export const metadata: Metadata = { title: "Como usamos seus dados" };

const dataDaVersao = (versao: string) => formatarData(new Date(`${versao.slice(0, 10)}T12:00:00Z`));

export default async function PaginaDosTermos({ searchParams }: { searchParams: Promise<{ mudou?: string }> }) {
  const contexto = await obterSessao(await headers());
  const colaborador = contexto?.papel === "colaborador" ? contexto : null;
  const aceite = colaborador && (await buscarAceite(colaborador));
  const falta = colaborador && !colaborador.termosAceitos;
  const troca = falta && (await buscarTroca(colaborador));
  const { mudou } = await searchParams;

  const texto = (
    <div className={`cartao ${estilos.texto}`}>
      <h1>Como usamos seus dados</h1>
      {falta && mudou && <p role="alert">O texto mudou enquanto você lia. Confira a versão nova antes de aceitar.</p>}
      {troca && (
        <p>
          O RH pediu para trocar seu e-mail. <Link href="/clube/email" className="link">Ver o pedido</Link>
        </p>
      )}
      {falta && !aceite && <p>Leia antes de começar. Leva um minuto, e você decide se aceita.</p>}
      {falta && aceite && (
        <p role="alert">
          O texto mudou desde o seu aceite. {colaborador?.familiar
            ? "Leia de novo antes de continuar."
            : "Agora ele também explica a entrada com matrícula e senha. O RH continua vendo o que você escreve no perfil, e isso só acontece se você aceitar."}
        </p>
      )}
      {(colaborador?.familiar ? TERMOS_DO_FAMILIAR : TERMOS).map(({ titulo, itens }) => (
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
        Versão de {dataDaVersao(VERSAO_DOS_TERMOS)}. Site em teste. Texto ainda sem revisão jurídica.
      </p>
      {falta && (
        <form action={aceitar}>
          <input type="hidden" name="versao" value={VERSAO_DOS_TERMOS} />
          <button className="botao">{aceite ? "Aceitar e continuar" : "Aceitar e ativar minha conta"}</button>
          <p className={estilos.nota}>Se preferir não aceitar agora, toque em “Sair”, no início da página.</p>
        </form>
      )}
      {aceite && !falta && (
        <p>
          Você aceitou a versão de {dataDaVersao(aceite.versao)} em {formatarDataEHora(aceite.em)}.
        </p>
      )}
      {!falta && (
        <Link href={contexto ? "/inicio" : "/"} className="link">
          Voltar ao início
        </Link>
      )}
    </div>
  );

  if (contexto) {
    return (
      <Moldura papel={falta ? undefined : contexto.papel} estreita>
        {texto}
      </Moldura>
    );
  }
  return (
    <>
      <TopoPublico />
      <main className={estilos.aberta}>{texto}</main>
    </>
  );
}
