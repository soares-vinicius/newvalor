import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { formatarCnpj } from "@/empresas/cnpj";
import { listarMarcas } from "@/marcas/marcas";
import estilos from "../admin.module.css";
import { AcoesDaMarca, FormularioDeMarca } from "./formulario";

export const metadata: Metadata = { title: "Marcas" };

export default async function PaginaDeMarcas() {
  const marcas = await listarMarcas(await exigirPapel("admin"));
  return (
    <Moldura papel="admin" atual="marcas">
      <div className="colunas">
        <section className="cartao">
          <h1>Cadastrar marca</h1>
          <FormularioDeMarca />
        </section>
        <section>
          <h2>Marcas cadastradas</h2>
          <p className={estilos.pedidas}>
            <Link href="/admin/marcas/pedidos" className="link">
              Ver as lojas mais pedidas pelos funcionários
            </Link>
          </p>
          {marcas.length === 0 && <p>Nenhuma marca ainda.</p>}
          <ul className="cartoes">
            {marcas.map(({ id, nome, cnpj, ativa, emailDoParceiro, lojas }) => (
              <li key={id} className="cartao">
                <h3>{nome}</h3>
                <p>
                  <span className={ativa ? "etiqueta etiqueta-ativa" : "etiqueta"}>{ativa ? "Ativa" : "Inativa"}</span>{" "}
                  {lojas === 1 ? "1 loja" : `${lojas} lojas`}
                </p>
                <p>{cnpj ? `CNPJ ${formatarCnpj(cnpj)}` : "CNPJ ainda não informado"}</p>
                {emailDoParceiro && <p>Parceiro: {emailDoParceiro}</p>}
                <AcoesDaMarca marcaId={id} nome={nome} ativa={ativa} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Moldura>
  );
}
