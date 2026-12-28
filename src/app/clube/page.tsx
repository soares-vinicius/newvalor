import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirTermos } from "@/acesso/exigir";
import { obterSessao } from "@/acesso/sessao";
import { Moldura } from "@/app/moldura";
import { comContexto } from "@/banco/conexao";
import { buscarTroca } from "@/colaboradores/troca-de-email";
import { formatarCentavos } from "@/comum/formatar";
import { listarUsos } from "@/cupons/cupons";
import { buscarEmpresa } from "@/empresas/buscar-empresa";
import { contarNovas } from "@/favoritos/favoritos";
import { buscarNoMapa, buscarOfertas } from "@/ofertas/buscar";
import { buscarPerfil } from "@/perfil/perfil";
import { Instalar } from "./no-celular";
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
  const { busca, loja, categoria, cidade, perto, ordem, pagina: paginaPedida } = await searchParams;
  const pagina = Math.min(Math.max(Math.trunc(Number(paginaPedida)) || 1, 1), 10_000);
  const [empresa, catalogo, troca, economia, novas, perfil] = await Promise.all([
    comContexto(contexto, (banco) => buscarEmpresa(banco, contexto.empresaId)),
    buscarOfertas(
      contexto,
      {
        busca: texto(busca),
        marca: texto(loja),
        categoria: texto(categoria),
        cidade: texto(cidade),
        perto: [perto ?? []].flat(),
        ordem: texto(ordem),
      },
      { limite: POR_PAGINA, deslocamento: (pagina - 1) * POR_PAGINA },
    ),
    contexto.papel === "colaborador" ? buscarTroca(contexto) : null,
    contexto.papel === "colaborador" ? listarUsos(contexto) : null,
    contexto.papel === "colaborador" ? contarNovas(contexto) : 0,
    buscarPerfil(contexto),
  ]);

  const noMapa = await buscarNoMapa(contexto, catalogo.filtro);

  return (
    <Moldura papel={contexto.papel} atual="promocoes">
      <div className={estilos.boasVindas}>
        <div>
          <h1>Promoções</h1>
          <p>
            {perfil?.dados.nome && `Olá, ${perfil.dados.nome}! `}Você entrou pela {empresa?.nome}.
          </p>
        </div>
        {economia && (
          <p className={estilos.economia}>
            Você já economizou <strong>{formatarCentavos(economia.total)}</strong>
          </p>
        )}
        {contexto.papel === "rh" && <p>Estas são as promoções que os funcionários veem. Só eles geram cupons.</p>}
      </div>
      {troca && (
        <p className={estilos.aviso}>
          O RH pediu para trocar seu e-mail.{" "}
          <Link href="/clube/email" className="link">
            Ver o pedido
          </Link>
        </p>
      )}
      {novas > 0 && (
        <p className={estilos.aviso}>
          {novas === 1 ? "1 promoção nova" : `${novas} promoções novas`} nas suas lojas favoritas.{" "}
          <Link href="/clube/favoritos" className="link">
            Ver novidades
          </Link>
        </p>
      )}
      {contexto.papel === "colaborador" && <Instalar dispensavel />}
      <Catalogo dados={catalogo} noMapa={noMapa} pagina={pagina} favoritar={contexto.papel === "colaborador"} />
      {contexto.papel === "colaborador" && (
        <p className={estilos.pedirLoja}>
          Não achou a loja que queria?{" "}
          {/* O que a pessoa buscou sem achar já vai escrito no pedido. */}
          <Link
            href={enderecoDoPedido({ nome: catalogo.total === 0 ? catalogo.filtro.busca : undefined, cidade: catalogo.filtro.cidade })}
            className="link"
          >
            Quero esta loja aqui
          </Link>
        </p>
      )}
      {contexto.papel === "colaborador" && (
        <p className={estilos.dados}>
          <Link href="/termos" className="link">
            Como usamos seus dados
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
