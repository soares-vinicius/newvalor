import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { buscarFicha } from "@/colaboradores/ficha";
import estilos from "../colaboradores.module.css";
import { CpfDaPessoa, Desligamento, EmailDaPessoa } from "./formularios";

export const metadata: Metadata = { title: "Ficha do colaborador" };

type Props = { params: Promise<{ id: string }> };

export default async function PaginaDaFicha({ params }: Props) {
  const ficha = await buscarFicha(await exigirPapel("rh"), (await params).id);
  if (!ficha) notFound();
  return (
    <Moldura papel="rh" atual="colaboradores" estreita>
      <h1>{ficha.email}</h1>
      <div className={estilos.ficha}>
        <section aria-labelledby="acesso" className="cartao">
          <h2 id="acesso">Acesso</h2>
          <Desligamento ficha={ficha} />
        </section>
        {!ficha.desligada && (
          <>
            <section aria-labelledby="cpf-da-pessoa" className="cartao">
              <h2 id="cpf-da-pessoa">Validar o CPF</h2>
              <p>O número não fica guardado. Digite o do documento para saber se é o mesmo do cadastro.</p>
              <CpfDaPessoa id={ficha.id} />
            </section>
            <section aria-labelledby="email-da-pessoa" className="cartao">
              <h2 id="email-da-pessoa">Corrigir o e-mail</h2>
              <p>A pessoa precisa entrar com o e-mail atual e confirmar a troca.</p>
              <EmailDaPessoa ficha={ficha} />
            </section>
          </>
        )}
      </div>
      <Link href="/rh/colaboradores" className="link">
        Ver colaboradores
      </Link>
    </Moldura>
  );
}
