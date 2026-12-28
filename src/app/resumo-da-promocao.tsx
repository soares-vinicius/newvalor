import { Foto } from "@/app/foto";
import { formatarCentavos, formatarData } from "@/comum/formatar";
import { nomeDaCategoria } from "@/ofertas/categorias";
import type { OfertaNaLista } from "@/ofertas/ofertas";
import { descreverVantagem } from "@/ofertas/vantagem";
import { Etiquetas } from "./etiquetas";
import estilos from "./resumo-da-promocao.module.css";

const numero = new Intl.NumberFormat("pt-BR");

/** Condições da promoção, iguais para o Parceiro que cria e para a equipe que aprova. */
export function ResumoDaPromocao({ oferta }: { oferta: OfertaNaLista }) {
  return (
    <>
      {oferta.imagemId && (
        <div className={estilos.imagem}>
          <Foto
            categoria={oferta.categoria}
            imagemId={oferta.imagemId}
            descricao={oferta.imagemDescricao || "Imagem da promoção, sem descrição"}
            sizes="20rem"
          />
        </div>
      )}
      <p>
        {nomeDaCategoria(oferta.categoria)}, {descreverVantagem(oferta)}
      </p>
      {oferta.precoInicialCentavos && <p>A partir de {formatarCentavos(oferta.precoInicialCentavos)}</p>}
      <p>
        {oferta.vencida ? "Venceu em" : "Vale até"} {formatarData(oferta.fim)}
      </p>
      <p>
        Até {numero.format(oferta.limitePorPessoa)} por pessoa, {numero.format(oferta.limiteTotal)} no total
      </p>
      {oferta.forma === "codigo" && (
        <p>
          Código promocional: <strong>{oferta.codigoPromocional}</strong>
        </p>
      )}
      <p>Lojas: {oferta.lojas.join("; ")}</p>
      {oferta.naoValePara && (
        <p>
          <strong>Não vale para:</strong> {oferta.naoValePara}
        </p>
      )}
      {oferta.descricao && <p className={estilos.descricao}>{oferta.descricao}</p>}
      <Etiquetas etiquetas={oferta.etiquetas} />
      {oferta.publica && (
        <div className={estilos.busca}>
          <p>Página aberta a todos, com este texto nos buscadores:</p>
          <p>
            <strong>{oferta.tituloBusca || oferta.titulo}</strong>
          </p>
          <p>{oferta.descricaoBusca || oferta.descricao || "Sem descrição."}</p>
        </div>
      )}
    </>
  );
}
