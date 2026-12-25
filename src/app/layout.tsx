import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NOME_PRODUTO } from "@/config/produto";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: NOME_PRODUTO, template: `%s | ${NOME_PRODUTO}` },
  description: "Clube de descontos que a empresa oferece aos colaboradores.",
};

export default function LayoutRaiz({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
