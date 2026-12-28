import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { formatarCnpj } from "@/empresas/cnpj";
import { buscarMinhaEmpresa } from "@/empresas/minha-empresa";
import estilos from "./empresa.module.css";

export const metadata: Metadata = { title: "Dados da empresa" };

export default async function PaginaDaEmpresa() {
  const empresa = await buscarMinhaEmpresa(await exigirPapel("rh"));
  const numeros = [
    ["Com acesso", empresa.comAcesso],
    ["Desligadas", empresa.desligadas],
    ["E-mails a confirmar", empresa.emailsAConfirmar],
  ] as const;
  return (
    <Moldura papel="rh" atual="colaboradores" estreita>
      <h1>{empresa.nome}</h1>
      <p>CNPJ {formatarCnpj(empresa.cnpj)}</p>
      <section aria-labelledby="pessoas" className={`cartao ${estilos.quadro}`}>
        <h2 id="pessoas">Pessoas</h2>
        <dl className={estilos.numeros}>
          {numeros.map(([rotulo, valor]) => (
            <div key={rotulo}>
              <dt>{rotulo}</dt>
              <dd>{valor.toLocaleString("pt-BR")}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="rh" className={`cartao ${estilos.quadro}`}>
        <h2 id="rh">Quem entra como RH</h2>
        <ul className={estilos.emails}>
          {empresa.emailsDoRh.map((email) => (
            <li key={email}>{email}</li>
          ))}
        </ul>
      </section>
      <p className={estilos.nota}>O nome e o CNPJ são cadastrados pela equipe do clube. Se algo estiver errado, avise a equipe.</p>
      <p className={estilos.nota}>
        Sua empresa usa contas da Microsoft, do Google ou outro login próprio? A equipe pode ligar esse login ao clube.
      </p>
      <Link href="/rh/colaboradores" className="link">
        Ver colaboradores
      </Link>
    </Moldura>
  );
}
