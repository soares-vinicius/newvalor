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
      <p>O CPF serve só para não cadastrar a mesma pessoa duas vezes. O número não fica guardado.</p>
      <div className={`cartao ${estilos.quadro}`}>
        <FormularioDePessoa />
      </div>
      <Link href="/rh/colaboradores" className="link">
        Ver colaboradores
      </Link>
    </Moldura>
  );
}
