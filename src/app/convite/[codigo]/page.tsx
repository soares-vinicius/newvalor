import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { obterSessao } from "@/acesso/sessao";
import entrada from "@/app/entrar/entrar.module.css";
import { Logo } from "@/app/logo";
import { emDemonstracao } from "@/config/demonstracao";
import { entradaPorSenha } from "@/config/entrada";
import { SLOGAN } from "@/config/produto";
import { buscarConvite } from "@/entrada/convite";
import { PrimeiroAcesso } from "./com-senha";
import { ConviteDeDemonstracao } from "./demonstracao";
import { FormularioDoConvite } from "./formulario";

// O endereço dá a conhecer a empresa: não vai para buscador nem para os sites que a pessoa abrir depois.
export const metadata: Metadata = { title: "Convite", robots: { index: false }, referrer: "no-referrer" };

export default async function PaginaDoConvite({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  if (await obterSessao(await headers())) redirect("/inicio");
  const empresa = await buscarConvite(codigo);
  return (
    <div className={entrada.pagina}>
      <header className={entrada.lateral}>
        <Link href="/">
          <Logo sobreAzul />
        </Link>
        <p>{SLOGAN}</p>
      </header>
      <main className={entrada.conteudo}>
        {!empresa ? (
          <div className="formulario">
            <h1>Este convite não vale mais</h1>
            <p>O RH pode ter trocado o endereço. Peça o convite novo a ele.</p>
          </div>
        ) : emDemonstracao() ? (
          <ConviteDeDemonstracao empresa={empresa.nome} tipo="funcionario" />
        ) : entradaPorSenha() ? (
          <PrimeiroAcesso convite={codigo} empresa={empresa.nome} />
        ) : (
          <FormularioDoConvite convite={codigo} empresa={empresa.nome} />
        )}
        <p className={entrada.outroCaminho}>
          {entradaPorSenha() ? "Já criou sua senha?" : "Já entrou antes ou a empresa cadastrou seu e-mail?"}{" "}
          <Link href="/entrar" className="link">
            {entradaPorSenha() ? "Entrar" : "Entrar com o e-mail"}
          </Link>
        </p>
      </main>
    </div>
  );
}
