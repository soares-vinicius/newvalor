import Form from "next/form";
import Link from "next/link";
import { escreverCentavos, formatarCentavos } from "@/comum/formatar";
import { TAMANHO_DA_BUSCA, type Catalogo as Dados, type Filtro } from "@/ofertas/buscar";
import { CATEGORIAS, nomeDaCategoria } from "@/ofertas/categorias";
import { localizarCidades } from "@/ofertas/lugares";
import { malhaEmVolta } from "@/ofertas/malha";
import type { CidadeNoMapa } from "@/ofertas/mapa";
import { ORDENS } from "@/ofertas/ordens";
import { Icone } from "../icone";
import { CartaoDaOferta, resumirCidades } from "./cartao";
import cartao from "./cartao.module.css";
import estilos from "./clube.module.css";
import { endereco } from "./endereco";
import { ProximoAMim } from "./proximo";

export const POR_PAGINA = 20;

type Props = {
  dados: Dados;
  /** As promoções por cidade, com "Próximo a mim" ligado. */
  noMapa: CidadeNoMapa[];
  pagina: number;
  /** Só o funcionário marca favoritos. */
  favoritar: boolean;
};

export async function Catalogo({ dados, noMapa, pagina, favoritar }: Props) {
  const { filtro, ofertas, total, cidades, marcas, alternativas } = dados;
  const { ordem, ...escolhas } = filtro;
  // A ordem que vale sem escolher nada fica com valor vazio, para não repetir no endereço.
  const padrao = filtro.perto ? undefined : "novas";
  const semFiltro = Object.keys(escolhas).length === 0;

  const localizadas = noMapa.flatMap((cidade) => localizarCidades([cidade.cidade]).map((lugar) => ({ ...cidade, ...lugar })));
  const formas = await malhaEmVolta(localizadas);

  const ultima = Math.max(Math.ceil(total / POR_PAGINA), 1);

  if (total === 0 && semFiltro) return <p>Ainda não há promoções disponíveis. Volte em breve.</p>;
  return (
    <>
      <nav aria-label="Categorias" className={estilos.categorias}>
        <Link href={endereco({ ...filtro, categoria: undefined })} aria-current={filtro.categoria ? undefined : "true"}>
          <Icone nome="promocoes" />
          Todas
        </Link>
        {CATEGORIAS.map(({ valor, rotulo }) => (
          <Link
            key={valor}
            href={endereco({ ...filtro, categoria: valor })}
            aria-current={filtro.categoria === valor ? "true" : undefined}
          >
            <Icone nome={valor} />
            {rotulo}
          </Link>
        ))}
      </nav>

      <Form action="/clube" role="search" className={`formulario ${estilos.filtros}`}>
        {filtro.categoria && <input type="hidden" name="categoria" value={filtro.categoria} />}
        {/* Escolher uma cidade na lista vale mais que "Próximo a mim". */}
        {filtro.perto?.map((cidade) => (
          <input key={cidade} type="hidden" name="perto" value={cidade} />
        ))}
        <div className={estilos.busca}>
          <label htmlFor="busca">Buscar</label>
          <input
            key={filtro.busca}
            id="busca"
            name="busca"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            maxLength={TAMANHO_DA_BUSCA}
            placeholder="Promoção ou loja"
            defaultValue={filtro.busca}
          />
        </div>
        <Lista nome="cidade" rotulo="Cidade" opcoes={cidades} escolhida={filtro.cidade} />
        <Lista nome="loja" rotulo="Loja" opcoes={marcas} escolhida={filtro.marca} />
        <div>
          <label htmlFor="ate">Pagar até (R$)</label>
          <input
            key={filtro.precoMaximo}
            id="ate"
            name="ate"
            inputMode="decimal"
            autoComplete="off"
            maxLength={12}
            defaultValue={filtro.precoMaximo && escreverCentavos(filtro.precoMaximo)}
          />
        </div>
        <div>
          <label htmlFor="ordem">Ordenar por</label>
          <select key={`${ordem} ${Boolean(filtro.perto)}`} id="ordem" name="ordem" defaultValue={ordem === padrao ? "" : ordem}>
            {filtro.perto && <option value="">Mais próximas</option>}
            {ORDENS.map(({ valor, rotulo }) => (
              <option key={valor} value={valor === padrao ? "" : valor}>
                {rotulo}
              </option>
            ))}
          </select>
        </div>
        <button className="botao">Filtrar</button>
      </Form>
      <ProximoAMim lugares={localizarCidades(cidades)} filtro={filtro} mapa={formas && { formas, cidades: localizadas }} />

      <p role="status" className={estilos.total}>
        {total === 0 ? "Nenhuma promoção com este filtro." : promocoes(total)}
        {total > 0 && filtro.perto && ` perto de você: ${resumirCidades(filtro.perto)}`}
        {filtro.precoMaximo && ". Só entram as que informam o preço."}
        {!semFiltro && (
          <>
            {" "}
            <Link href={endereco({ ordem })} className="link">
              Limpar filtros
            </Link>
          </>
        )}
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
          <CartaoDaOferta key={oferta.id} oferta={oferta} favoritar={favoritar} prioridade={posicao < 3} />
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

/** A opção pedida continua no campo mesmo quando não tem promoção. */
function Lista({ nome, rotulo, opcoes, escolhida }: { nome: string; rotulo: string; opcoes: string[]; escolhida?: string }) {
  const naLista = opcoes.find((opcao) => opcao.toLowerCase() === escolhida?.toLowerCase());
  return (
    <div>
      <label htmlFor={nome}>{rotulo}</label>
      <select key={escolhida} id={nome} name={nome} defaultValue={naLista ?? escolhida ?? ""}>
        <option value="">Todas</option>
        {(escolhida && !naLista ? [...opcoes, escolhida] : opcoes).map((opcao) => (
          <option key={opcao}>{opcao}</option>
        ))}
      </select>
    </div>
  );
}

function descrever({ busca, marca, categoria, cidade, perto, precoMaximo }: Filtro): string {
  if (!busca && !marca && !categoria && !cidade && !perto && !precoMaximo) return "Ver todas as promoções";
  const oQue = categoria ? nomeDaCategoria(categoria) : "Todas as categorias";
  const onde = perto ? "perto de você" : cidade ? `em ${cidade}` : "em todas as cidades";
  return `${oQue} ${onde}${marca ? `, loja ${marca}` : ""}${busca ? `, com “${busca}”` : ""}${precoMaximo ? `, até ${formatarCentavos(precoMaximo)}` : ""}`;
}

function promocoes(total: number): string {
  return total === 1 ? "1 promoção" : `${total.toLocaleString("pt-BR")} promoções`;
}
