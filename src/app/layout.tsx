import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans, Space_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { emDemonstracao } from "@/config/demonstracao";
import { entradaPorSenha } from "@/config/entrada";
import { DESCRICAO, NOME_PRODUTO } from "@/config/produto";
import "./globals.css";

// O Next baixa as fontes ao publicar e serve do próprio site: o navegador da pessoa não chama o Google.
const titulo = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--fonte-titulo" });
const corpo = Inter({ subsets: ["latin"], variable: "--fonte-texto" });
const numero = Space_Grotesk({ subsets: ["latin"], variable: "--fonte-numero" });

export const metadata: Metadata = {
  title: { default: NOME_PRODUTO, template: `%s | ${NOME_PRODUTO}` },
  description: DESCRICAO,
  // Fora dos buscadores: na demonstração e no site em teste, que ainda entra com senha, os dados são inventados.
  robots: emDemonstracao() || entradaPorSenha() ? { index: false } : undefined,
};

export const viewport: Viewport = { themeColor: "#0f2942" };

/** O navegador oferece a instalação uma vez, às vezes antes de a página ligar. Guarda a oferta para o botão "Instalar". */
const GUARDAR_INSTALACAO = `addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); window.ofertaDeInstalar = e; dispatchEvent(new Event("instalacao")); });`;

export default function LayoutRaiz({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`${titulo.variable} ${corpo.variable} ${numero.variable}`}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: GUARDAR_INSTALACAO }} />
        {emDemonstracao() && (
          <aside aria-label="Aviso" className="faixa-da-demonstracao">
            Demonstração com dados fictícios. Não digite CPF, e-mail ou outro dado real. Nenhum e-mail é enviado.
          </aside>
        )}
        {children}
      </body>
    </html>
  );
}
