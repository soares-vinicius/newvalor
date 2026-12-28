import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirTermos } from "@/acesso/exigir";
import { obterSessao } from "@/acesso/sessao";
import { Moldura } from "@/app/moldura";
import { comContexto } from "@/banco/conexao";
import { lerCentavos } from "@/comum/formatar";
import { buscarEmpresa } from "@/empresas/buscar-empresa";
import { buscarNoMapa, buscarOfertas } from "@/ofertas/buscar";
import { Catalogo, POR_PAGINA } from "./catalogo";
import { enderecoDoPedido } from "./endereco";
import estilos from "./clube.module.css";

export const metadata: Metadata = { title: "Promoções" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PaginaDoClube({ searchParams }: Props) {
  const contexto = await obterSessao(await headers());
  if (!contexto) redirect("/entrar");
  if (contexto.papel === "admin") redirect("/admin/empresas");
  if (contexto.papel === "parceiro") redirect("/parceiro");
  exigirTermos(contexto);
  const { busca, loja, categoria, cidade, perto, ate, ordem, pagina: paginaPedida } = await searchParams;
  const pagina = Math.min(Math.max(Math.trunc(Number(paginaPedida)) || 1, 1), 10_000);
  const [empresa, catalogo] = await Promise.all([
    comContexto(contexto, (banco) => buscarEmpresa(banco, contexto.empresaId)),
    buscarOfertas(
      contexto,
      {
        busca: texto(busca),
        marca: texto(loja),
        categoria: texto(categoria),
        cidade: texto(cidade),
        perto: [perto ?? []].flat(),
        precoMaximo: lerCentavos(texto(ate) ?? "") ?? undefined,
        ordem: texto(ordem),
      },
      { limite: POR_PAGINA, deslocamento: (pagina - 1) * POR_PAGINA },
    ),
  ]);

  const noMapa = await buscarNoMapa(contexto, catalogo.filtro);

  return (
    <Moldura papel={contexto.papel} atual="promocoes">
      {contexto.papel === "rh" ? (
        <div className={estilos.boasVindas}>
          <div>
            <h1>Promoções</h1>
            <p>Você entrou pela {empresa?.nome}.</p>
          </div>
          <p>Estas são as promoções que os funcionários veem. Só eles geram cupons.</p>
        </div>
      ) : (
        <h1>Explorar</h1>
      )}
      <Catalogo dados={catalogo} noMapa={noMapa} pagina={pagina} favoritar={contexto.papel === "colaborador"} />
      {contexto.papel === "colaborador" && (
        <p className={estilos.pedirLoja}>
          <Link href="/clube/perguntar" className="link">
            Pergunte ao assistente
          </Link>{" "}
          ou peça a loja que falta:{" "}
          {/* O que a pessoa buscou sem achar já vai escrito no pedido. */}
          <Link
            href={enderecoDoPedido({ nome: catalogo.total === 0 ? catalogo.filtro.busca : undefined, cidade: catalogo.filtro.cidade })}
            className="link"
          >
            Quero esta loja aqui
          </Link>
        </p>
      )}
    </Moldura>
  );
}

/** Parâmetro repetido no endereço chega como lista e é ignorado. */
function texto(valor: string | string[] | undefined): string | undefined {
  return typeof valor === "string" ? valor : undefined;
}
