import type { Metadata } from "next";
import Form from "next/form";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { obterSessao } from "@/acesso/sessao";
import { comContexto } from "@/banco/conexao";
import { buscarTroca } from "@/colaboradores/troca-de-email";
import { formatarCentavos } from "@/comum/formatar";
import { listarUsos } from "@/cupons/cupons";
import { buscarEmpresa } from "@/empresas/buscar-empresa";
import { contarNovas } from "@/favoritos/favoritos";
import { buscarOfertas, TAMANHO_DA_BUSCA } from "@/ofertas/buscar";
import { CATEGORIAS } from "@/ofertas/categorias";
import { buscarPerfil } from "@/perfil/perfil";
import { CartaoDaOferta } from "../clube/cartao";
import clube from "../clube/clube.module.css";
import { endereco } from "../clube/endereco";
import { Instalar } from "../clube/no-celular";
import { Icone } from "../icone";
import { Moldura } from "../moldura";
import estilos from "./inicio.module.css";

export const metadata: Metadata = { title: "Início" };

const DESTAQUES = 6;

/** Primeira tela de quem entra. Só o funcionário tem Início; os outros seguem para a própria área. */
export default async function PaginaDeInicio() {
  const papel = (await obterSessao(await headers()))?.papel;
  if (papel && papel !== "colaborador") redirect("/clube");
  const contexto = await exigirPapel("colaborador");
  const [empresa, perfil, economia, novas, troca, { ofertas }] = await Promise.all([
    comContexto(contexto, (banco) => buscarEmpresa(banco, contexto.empresaId)),
    buscarPerfil(contexto),
    listarUsos(contexto),
    contarNovas(contexto),
    buscarTroca(contexto),
    buscarOfertas(contexto, { ordem: "maior-desconto" }, { limite: DESTAQUES }),
  ]);
  return (
    <Moldura papel="colaborador" atual="casa">
      <div className={clube.boasVindas}>
        <div>
          <h1>{perfil?.dados.nome ? `Olá, ${perfil.dados.nome}!` : "Olá!"}</h1>
          <p>Você entrou pela {empresa?.nome}.</p>
        </div>
        <p className={clube.economia}>
          Você já economizou <strong>{formatarCentavos(economia.total)}</strong>
        </p>
      </div>
      {troca && (
        <p className={clube.aviso}>
          O RH pediu para trocar seu e-mail.{" "}
          <Link href="/clube/email" className="link">
            Ver o pedido
          </Link>
        </p>
      )}
      {novas > 0 && (
        <p className={clube.aviso}>
          {novas === 1 ? "1 promoção nova" : `${novas} promoções novas`} nas suas lojas favoritas.{" "}
          <Link href="/clube/favoritos" className="link">
            Ver novidades
          </Link>
        </p>
      )}
      <Instalar dispensavel />

      <Form action="/clube" role="search" className={`formulario ${estilos.busca}`}>
        <input
          name="busca"
          type="search"
          aria-label="Buscar promoção ou loja"
          placeholder="Promoção ou loja"
          enterKeyHint="search"
          autoComplete="off"
          maxLength={TAMANHO_DA_BUSCA}
        />
        <button className="botao">Buscar</button>
      </Form>
      <Link href="/clube/perguntar" className={estilos.perguntar}>
        <Icone nome="assistente" tamanho={28} />
        <span>
          <strong>Pergunte ao assistente</strong>
          “O que vale perto de mim por até R$&nbsp;50?”
        </span>
      </Link>

      <nav aria-label="Categorias" className={estilos.categorias}>
        {CATEGORIAS.filter(({ valor }) => valor !== "outros").map(({ valor, rotulo }) => (
          <Link key={valor} href={endereco({ categoria: valor })}>
            <Icone nome={valor} tamanho={28} />
            {rotulo}
          </Link>
        ))}
      </nav>

      <section aria-labelledby="destaques">
        <div className={estilos.topo}>
          <h2 id="destaques">Maiores descontos</h2>
          <Link href={endereco({ ordem: "maior-desconto" })} className="link">
            Ver todos
          </Link>
        </div>
        {ofertas.length === 0 ? (
          <p>Ainda não há promoções disponíveis. Volte em breve.</p>
        ) : (
          <ul className={estilos.destaques}>
            {ofertas.map((oferta, posicao) => (
              <CartaoDaOferta key={oferta.id} oferta={oferta} favoritar prioridade={posicao < 2} />
            ))}
          </ul>
        )}
      </section>
      {!contexto.familiar && (
        <p>
          Sua família também pode usar os descontos.{" "}
          <Link href="/clube/familiares" className="link">
            Convidar familiares
          </Link>
        </p>
      )}
    </Moldura>
  );
}
