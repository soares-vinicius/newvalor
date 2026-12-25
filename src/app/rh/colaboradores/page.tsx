import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import estilos from "./colaboradores.module.css";
import { Importacao } from "./importacao";

export const metadata: Metadata = { title: "Importar colaboradores" };

export default async function PaginaDeColaboradores() {
  await exigirPapel("rh");
  return (
    <main className={estilos.pagina}>
      <Cabecalho />
      <h1>Importar colaboradores</h1>
      <p>
        Envie um arquivo CSV com as colunas <strong>email</strong> e <strong>cpf</strong>. Antes de gravar, você confere
        o resultado.
      </p>
      <p>Quem não está na planilha continua com acesso.</p>
      <Importacao />
      <Link href="/clube">Voltar ao início</Link>
    </main>
  );
}
