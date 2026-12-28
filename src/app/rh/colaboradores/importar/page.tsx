import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import estilos from "./importar.module.css";
import { Importacao } from "./importacao";

export const metadata: Metadata = { title: "Importar colaboradores" };

export default async function PaginaDeImportacao() {
  await exigirPapel("rh");
  return (
    <Moldura papel="rh" atual="colaboradores" estreita>
      <h1>Importar colaboradores</h1>
      <p>
        Envie um arquivo CSV com as colunas <strong>email</strong> e <strong>cpf</strong>. A coluna{" "}
        <strong>matricula</strong> é opcional. Antes de gravar, você confere o resultado.
      </p>
      <p>
        Se a pessoa não tem e-mail da empresa, deixe o campo em branco. Ela entra pelo{" "}
        <Link href="/rh/divulgar" className="link">
          convite
        </Link>
        , com o CPF e um e-mail dela.
      </p>
      <p>Quem não está na planilha continua com acesso.</p>
      <p>
        Para receber a lista direto do sistema da empresa, use a{" "}
        <Link href="/rh/folha" className="link">
          ligação com a folha
        </Link>
        .
      </p>
      <div className={`cartao ${estilos.quadro}`}>
        <Importacao />
      </div>
      <Link href="/rh/colaboradores" className="link">
        Ver colaboradores
      </Link>
    </Moldura>
  );
}
