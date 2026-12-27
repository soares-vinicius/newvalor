import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import estilos from "../colaboradores.module.css";
import { FormularioDePessoa } from "./formulario";

export const metadata: Metadata = { title: "Cadastrar uma pessoa" };

export default async function PaginaDeNovaPessoa() {
  await exigirPapel("rh");
  return (
    <Moldura papel="rh" atual="colaboradores" estreita>
      <h1>Cadastrar uma pessoa</h1>
      <p>O CPF identifica a pessoa e evita cadastro repetido. O número que você digita aqui não fica guardado.</p>
      <div className={`cartao ${estilos.quadro}`}>
        <FormularioDePessoa />
      </div>
      <Link href="/rh/colaboradores" className="link">
        Ver colaboradores
      </Link>
    </Moldura>
  );
}
