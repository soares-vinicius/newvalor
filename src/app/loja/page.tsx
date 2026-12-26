import type { Metadata } from "next";
import Link from "next/link";
import { NOME_PRODUTO } from "@/config/produto";
import { Caixa } from "./caixa";
import estilos from "./loja.module.css";

export const metadata: Metadata = { title: "Validar cupom" };

export default function PaginaDoCaixa() {
  return (
    <main className={estilos.pagina}>
      <Link href="/" className="nome-do-produto">
        {NOME_PRODUTO}
      </Link>
      <h1>Validar cupom</h1>
      <p>Confirme antes de cobrar. Depois de validado, o cupom não pode ser usado de novo.</p>
      <Caixa />
    </main>
  );
}
