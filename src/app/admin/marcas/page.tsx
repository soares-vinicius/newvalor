import type { Metadata } from "next";
import { exigirPapel } from "@/acesso/exigir";
import { Cabecalho } from "@/app/cabecalho";
import { listarMarcas } from "@/marcas/marcas";
import { NavegacaoDaEquipe } from "@/app/navegacao";
import { AcoesDaMarca, FormularioDeMarca } from "./formulario";
import estilos from "./marcas.module.css";

export const metadata: Metadata = { title: "Marcas" };

export default async function PaginaDeMarcas() {
  const marcas = await listarMarcas(await exigirPapel("admin"));
  return (
    <main className={estilos.pagina}>
      <Cabecalho />
      <NavegacaoDaEquipe atual="marcas" />
      <h1>Cadastrar marca</h1>
      <FormularioDeMarca />
      <h2>Marcas cadastradas</h2>
      {marcas.length === 0 && <p>Nenhuma marca ainda.</p>}
      <ul className={estilos.lista}>
        {marcas.map(({ id, nome, ativa, emailDoParceiro, lojas }) => (
          <li key={id}>
            <h3>{nome}</h3>
            <p>
              {ativa ? "Ativa" : "Inativa"}, com {lojas === 1 ? "1 loja" : `${lojas} lojas`}
            </p>
            {emailDoParceiro && <p>Parceiro: {emailDoParceiro}</p>}
            <AcoesDaMarca marcaId={id} nome={nome} ativa={ativa} />
          </li>
        ))}
      </ul>
    </main>
  );
}
