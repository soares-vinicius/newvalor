import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirTermos } from "@/acesso/exigir";
import { obterSessao } from "@/acesso/sessao";
import { Cabecalho } from "@/app/cabecalho";
import { Icone } from "@/app/icone";
import { comContexto } from "@/banco/conexao";
import { buscarTroca } from "@/colaboradores/troca-de-email";
import { buscarEmpresa } from "@/empresas/buscar-empresa";
import { buscarOfertas } from "@/ofertas/buscar";
import { Catalogo, POR_PAGINA } from "./catalogo";
import estilos from "./clube.module.css";

export const metadata: Metadata = { title: "Promoções" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PaginaDoClube({ searchParams }: Props) {
  const contexto = await obterSessao(await headers());
  if (!contexto) redirect("/entrar");
  if (contexto.papel === "admin") redirect("/admin/empresas");
  if (contexto.papel === "parceiro") redirect("/parceiro");
  exigirTermos(contexto);
  const { categoria, cidade, pagina: paginaPedida } = await searchParams;
  const pagina = Math.min(Math.max(Math.trunc(Number(paginaPedida)) || 1, 1), 10_000);
  const [empresa, catalogo, troca] = await Promise.all([
    comContexto(contexto, (banco) => buscarEmpresa(banco, contexto.empresaId)),
    buscarOfertas(contexto, { categoria: texto(categoria), cidade: texto(cidade) }, {
      limite: POR_PAGINA,
      deslocamento: (pagina - 1) * POR_PAGINA,
    }),
    contexto.papel === "colaborador" ? buscarTroca(contexto) : null,
  ]);

  return (
    <main className={estilos.pagina}>
      <Cabecalho />
      <h1>Promoções</h1>
      <p>Você entrou pela {empresa?.nome}.</p>
      {troca && (
        <p className={estilos.aviso}>
          O RH pediu para trocar seu e-mail. <Link href="/clube/email">Ver o pedido</Link>
        </p>
      )}
      {contexto.papel === "rh" && (
        <>
          <p>Estas são as promoções que os funcionários veem. Só eles geram cupons.</p>
          <p className={estilos.atalho}>
            <Link href="/rh/colaboradores" className={`botao botao-secundario ${estilos.comIcone}`}>
              <Icone nome="colaboradores" />
              Colaboradores
            </Link>
            <Link href="/rh/painel" className={`botao botao-secundario ${estilos.comIcone}`}>
              <Icone nome="painel" />
              Painel
            </Link>
            <Link href="/assistente" className={`botao botao-secundario ${estilos.comIcone}`}>
              <Icone nome="assistente" />
              Assistente de IA
            </Link>
          </p>
        </>
      )}
      {contexto.papel === "colaborador" && (
        <p className={estilos.atalho}>
          <Link href="/clube/cupons" className={`botao botao-secundario ${estilos.comIcone}`}>
            <Icone nome="limite" />
            Meus cupons
          </Link>
          <Link href="/assistente" className={`botao botao-secundario ${estilos.comIcone}`}>
            <Icone nome="assistente" />
            Assistente de IA
          </Link>
        </p>
      )}
      <Catalogo dados={catalogo} pagina={pagina} />
      {contexto.papel === "colaborador" && (
        <p className={estilos.atalho}>
          <Link href="/termos">Como usamos seus dados</Link>
        </p>
      )}
    </main>
  );
}

/** Parâmetro repetido no endereço chega como lista e é ignorado. */
function texto(valor: string | string[] | undefined): string | undefined {
  return typeof valor === "string" ? valor : undefined;
}
