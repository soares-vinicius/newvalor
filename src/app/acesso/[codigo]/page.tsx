import type { Metadata } from "next";
import Link from "next/link";
import entrada from "@/app/entrar/entrar.module.css";
import { Logo } from "@/app/logo";
import { SLOGAN } from "@/config/produto";
import { contaDoLink } from "@/entrada/senha";
import { FormularioDaSenha } from "./formulario";

// O endereço dá acesso a uma conta: não vai para buscador nem para os sites que a pessoa abrir depois.
export const metadata: Metadata = { title: "Criar senha", robots: { index: false }, referrer: "no-referrer" };

/** Abrir a página não gasta o link: o WhatsApp a visita sozinho para mostrar a prévia. */
export default async function PaginaDoLinkDeAcesso({ params }: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;
  const email = await contaDoLink(codigo);
  return (
    <div className={entrada.pagina}>
      <header className={entrada.lateral}>
        <Link href="/">
          <Logo sobreAzul />
        </Link>
        <p>{SLOGAN}</p>
      </header>
      <main className={entrada.conteudo}>
        {email ? (
          <FormularioDaSenha codigo={codigo} email={email} />
        ) : (
          <div className="formulario">
            <h1>Este link não vale mais</h1>
            <p>Ele serve uma vez só e vence em 7 dias. Peça outro à equipe.</p>
          </div>
        )}
        <p className={entrada.outroCaminho}>
          Já tem uma senha?{" "}
          <Link href="/entrar" className="link">
            Entrar
          </Link>
        </p>
      </main>
    </div>
  );
}
