import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { formatarData } from "@/comum/formatar";
import { listarMaisPedidas } from "@/pedidos/pedidos";
import estilos from "../../admin.module.css";

export const metadata: Metadata = { title: "Lojas mais pedidas" };

export default async function PaginaDasMaisPedidas() {
  const lojas = await listarMaisPedidas(await exigirPapel("admin"));
  return (
    <Moldura papel="admin" atual="marcas">
      <h1>Lojas mais pedidas</h1>
      <p className={estilos.ajuda}>
        O que os funcionários pediram em “Quero esta loja aqui”. A loja sai da lista quando a marca tem uma loja cadastrada na cidade.
      </p>
      {lojas.length === 0 ? (
        <p className={estilos.secao}>Nenhum pedido em aberto.</p>
      ) : (
        <ol className={`cartoes ${estilos.secao}`}>
          {lojas.map(({ nome, cidade, pessoas, ultimoEm }) => (
            <li key={`${nome}, ${cidade}`} className="cartao">
              <h2>{nome}</h2>
              <p>{cidade}</p>
              <p>
                <strong>{pessoas === 1 ? "1 pessoa pediu" : `${pessoas.toLocaleString("pt-BR")} pessoas pediram`}</strong>
              </p>
              <p className={estilos.ajuda}>Último pedido em {formatarData(ultimoEm)}</p>
            </li>
          ))}
        </ol>
      )}
      <p className={estilos.voltar}>
        <Link href="/admin/marcas" className="link">
          Voltar às marcas
        </Link>
      </p>
    </Moldura>
  );
}
