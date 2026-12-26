import type { Metadata } from "next";
import { TopoPublico } from "@/app/moldura";
import { Caixa } from "./caixa";
import estilos from "./loja.module.css";

export const metadata: Metadata = { title: "Validar cupom" };

export default function PaginaDoCaixa() {
  return (
    <>
      <TopoPublico />
      <main className={estilos.pagina}>
        <h1>Validar cupom</h1>
        <p>Confirme antes de cobrar. Depois de validado, o cupom não pode ser usado de novo.</p>
        <div className={`cartao ${estilos.quadro}`}>
          <Caixa />
        </div>
      </main>
    </>
  );
}
