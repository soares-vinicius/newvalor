import Form from "next/form";
import Link from "next/link";
import type { Catalogo as Dados, Filtro } from "@/ofertas/buscar";
import { CATEGORIAS, nomeDaCategoria } from "@/ofertas/categorias";
import { Icone } from "../icone";
import { CartaoDaOferta } from "./cartao";
import cartao from "./cartao.module.css";
import estilos from "./clube.module.css";

export const POR_PAGINA = 20;

export function Catalogo({ dados, pagina }: { dados: Dados; pagina: number }) {
  const { filtro, ofertas, total, cidades, alternativas } = dados;
  const semFiltro = !filtro.categoria && !filtro.cidade;
  // A cidade pedida continua no campo mesmo quando não tem promoção.
  const naLista = cidades.find((cidade) => cidade.toLowerCase() === filtro.cidade?.toLowerCase());
  const opcoes = filtro.cidade && !naLista ? [...cidades, filtro.cidade] : cidades;

  const ultima = Math.max(Math.ceil(total / POR_PAGINA), 1);

  if (total === 0 && semFiltro) return <p>Ainda não há promoções disponíveis. Volte em breve.</p>;
  return (
    <>
      <nav aria-label="Categorias" className={estilos.categorias}>
        <Link href={endereco({ cidade: filtro.cidade })} aria-current={filtro.categoria ? undefined : "true"}>
          <Icone nome="promocoes" />
          Todas
        </Link>
        {CATEGORIAS.map(({ valor, rotulo }) => (
          <Link
            key={valor}
            href={endereco({ categoria: valor, cidade: filtro.cidade })}
            aria-current={filtro.categoria === valor ? "true" : undefined}
          >
            <Icone nome={valor} />
            {rotulo}
          </Link>
        ))}
      </nav>

      <Form action="/clube" role="search" className={`formulario ${estilos.filtros}`}>
        {filtro.categoria && <input type="hidden" name="categoria" value={filtro.categoria} />}
        <div>
          <label htmlFor="cidade">Cidade</label>
          <select key={filtro.cidade} id="cidade" name="cidade" defaultValue={naLista ?? filtro.cidade ?? ""}>
            <option value="">Todas</option>
            {opcoes.map((cidade) => (
              <option key={cidade}>{cidade}</option>
            ))}
          </select>
        </div>
        <button className="botao">Filtrar</button>
      </Form>

      <p role="status" className={estilos.total}>
        {total === 0 ? "Nenhuma promoção com este filtro." : promocoes(total)}
      </p>

      {alternativas.length > 0 && (
        <>
          <h2>Tente assim</h2>
          <ul className={estilos.alternativas}>
            {alternativas.map(({ total: quantas, ...outro }) => (
              <li key={endereco(outro)}>
                <Link href={endereco(outro)}>{descrever(outro)}</Link>: {promocoes(quantas)}
              </li>
            ))}
          </ul>
        </>
      )}

      <ul className={cartao.lista}>
        {ofertas.map((oferta, posicao) => (
          <CartaoDaOferta key={oferta.id} oferta={oferta} prioridade={posicao < 3} />
        ))}
      </ul>

      {(ultima > 1 || pagina > ultima) && (
        <nav aria-label="Páginas" className={estilos.paginas}>
          {pagina > 1 && <Link href={endereco(filtro, Math.min(pagina - 1, ultima))}>Anteriores</Link>}
          <span>
            Página {pagina} de {ultima}
          </span>
          {pagina < ultima && <Link href={endereco(filtro, pagina + 1)}>Próximas</Link>}
        </nav>
      )}
    </>
  );
}

function endereco({ categoria, cidade }: Filtro, pagina = 1): string {
  const busca = new URLSearchParams();
  if (categoria) busca.set("categoria", categoria);
  if (cidade) busca.set("cidade", cidade);
  if (pagina > 1) busca.set("pagina", String(pagina));
  return busca.size > 0 ? `/clube?${busca}` : "/clube";
}

function descrever({ categoria, cidade }: Filtro): string {
  if (cidade) return `Todas as categorias em ${cidade}`;
  if (categoria) return `${nomeDaCategoria(categoria)} em todas as cidades`;
  return "Ver todas as promoções";
}

function promocoes(total: number): string {
  return total === 1 ? "1 promoção" : `${total.toLocaleString("pt-BR")} promoções`;
}
