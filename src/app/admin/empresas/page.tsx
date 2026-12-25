import type { Metadata } from "next";
import { exigirPapel } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import { formatarCnpj } from "@/empresas/cnpj";
import { listarEmpresas } from "@/empresas/listar-empresas";
import { NavegacaoDaEquipe } from "@/app/navegacao";
import estilos from "./empresas.module.css";
import { BotaoDeConvite, FormularioDeEmpresa } from "./formulario";

export const metadata: Metadata = { title: "Empresas" };

export default async function PaginaDeEmpresas() {
  const empresas = await listarEmpresas(await exigirPapel("admin"));
  return (
    <main className={estilos.pagina}>
      <Cabecalho />
      <NavegacaoDaEquipe atual="empresas" />
      <h1>Cadastrar empresa</h1>
      <FormularioDeEmpresa />
      <h2>Empresas cadastradas</h2>
      {empresas.length === 0 && <p>Nenhuma empresa ainda.</p>}
      <ul className={estilos.lista}>
        {empresas.map((empresa) => (
          <li key={empresa.id}>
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
    </main>
  );
}
