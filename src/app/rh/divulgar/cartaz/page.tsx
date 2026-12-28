import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Logo } from "@/app/logo";
import { QrCode } from "@/app/qr-code";
import { buscarDivulgacao } from "@/divulgacao/divulgacao";
import { passos, PROMESSA } from "@/divulgacao/textos";
import estilos from "./cartaz.module.css";
import { Imprimir } from "./imprimir";

export const metadata: Metadata = { title: "Cartaz do clube" };

export default async function PaginaDoCartaz() {
  const divulgacao = await buscarDivulgacao(await exigirPapel("rh"));
  return (
    <>
      <nav aria-label="Cartaz" className={estilos.barra}>
        <Link href="/rh/divulgar" className="link">
          Voltar
        </Link>
        <Imprimir />
      </nav>
      <main className={estilos.folha}>
        <header className={estilos.topo}>
          <Logo sobreAzul />
          <h1>Descontos para quem trabalha na {divulgacao.empresa}</h1>
        </header>
        <div className={estilos.qr}>
          <QrCode texto={divulgacao.endereco} rotulo="QR code para entrar no clube" />
          <p>Aponte a câmera do celular</p>
        </div>
        <ol className={estilos.passos}>
          {passos(divulgacao).map((passo) => (
            <li key={passo}>{passo}</li>
          ))}
        </ol>
        <footer className={estilos.rodape}>
          <p>{PROMESSA}</p>
          <p className={estilos.endereco}>{divulgacao.endereco.replace(/^https?:\/\//, "")}</p>
        </footer>
      </main>
    </>
  );
}
