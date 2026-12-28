import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { obterSessao } from "@/acesso/sessao";
import { PrimeiroAcesso } from "@/app/convite/[codigo]/com-senha";
import { ConviteDeDemonstracao } from "@/app/convite/[codigo]/demonstracao";
import { FormularioDoConvite } from "@/app/convite/[codigo]/formulario";
import entrada from "@/app/entrar/entrar.module.css";
import { Logo } from "@/app/logo";
import { emDemonstracao } from "@/config/demonstracao";
import { entradaPorSenha } from "@/config/entrada";
import { SLOGAN } from "@/config/produto";
import { buscarConviteDeFamiliar } from "@/entrada/familiar";

// O endereço dá acesso a quem o recebe primeiro: não vai para buscador nem para os sites que a pessoa abrir depois.
export const metadata: Metadata = { title: "Convite de familiar", robots: { index: false }, referrer: "no-referrer" };

export default async function PaginaDoConviteDeFamiliar({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  if (await obterSessao(await headers())) redirect("/inicio");
  const convite = await buscarConviteDeFamiliar(codigo);
  return (
    <div className={entrada.pagina}>
      <header className={entrada.lateral}>
        <Link href="/">
          <Logo sobreAzul />
        </Link>
        <p>{SLOGAN}</p>
      </header>
      <main className={entrada.conteudo}>
        {!convite ? (
          <div className="formulario">
            <h1>Este convite não vale mais</h1>
            <p>Ele serve para uma pessoa só e vence em 7 dias. Peça outro a quem convidou você.</p>
          </div>
        ) : emDemonstracao() ? (
          <ConviteDeDemonstracao empresa={convite.empresa} tipo="familiar" />
        ) : entradaPorSenha() ? (
          <PrimeiroAcesso convite={codigo} empresa={convite.empresa} familiar />
        ) : (
          <FormularioDoConvite convite={codigo} empresa={convite.empresa} familiar />
        )}
        <p className={entrada.outroCaminho}>
          Já tem uma conta?{" "}
          <Link href="/entrar" className="link">
            Entrar
          </Link>
        </p>
      </main>
    </div>
  );
}
