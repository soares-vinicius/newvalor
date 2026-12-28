import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { emDemonstracao } from "@/config/demonstracao";
import { NOME_PRODUTO } from "@/config/produto";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: NOME_PRODUTO, template: `%s | ${NOME_PRODUTO}` },
  description: "Clube de descontos que a empresa oferece aos colaboradores.",
  // Os dados são inventados: a demonstração não deve aparecer em buscadores.
  robots: emDemonstracao() ? { index: false } : undefined,
};

export const viewport: Viewport = { themeColor: "#0b1f3f" };

/** O navegador oferece a instalação uma vez, às vezes antes de a página ligar. Guarda a oferta para o botão "Instalar". */
const GUARDAR_INSTALACAO = `addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); window.ofertaDeInstalar = e; dispatchEvent(new Event("instalacao")); });`;

export default function LayoutRaiz({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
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
