import type { Metadata } from "next";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { formatarCnpj } from "@/empresas/cnpj";
import { listarEmpresas } from "@/empresas/listar-empresas";
import { BotaoDeConvite, FormularioDeEmpresa } from "./formulario";

export const metadata: Metadata = { title: "Empresas" };

export default async function PaginaDeEmpresas() {
  const empresas = await listarEmpresas(await exigirPapel("admin"));
  return (
    <Moldura papel="admin" atual="empresas">
      <div className="colunas">
        <section className="cartao">
          <h1>Cadastrar empresa</h1>
          <FormularioDeEmpresa />
        </section>
        <section>
          <h2>Empresas cadastradas</h2>
          {empresas.length === 0 && <p>Nenhuma empresa ainda.</p>}
          <ul className="cartoes">
            {empresas.map((empresa) => (
              <li key={empresa.id} className="cartao">
                <h3>{empresa.nome}</h3>
                <p>CNPJ {formatarCnpj(empresa.cnpj)}</p>
                {empresa.emailDoRh && (
                  <>
                    <p>RH: {empresa.emailDoRh}</p>
                    <BotaoDeConvite empresaId={empresa.id} nome={empresa.nome} />
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Moldura>
  );
}
