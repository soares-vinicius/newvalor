import { formatarData } from "@/comum/formatar";
import { nomeDaCategoria } from "@/ofertas/categorias";
import type { OfertaNaLista } from "@/ofertas/ofertas";

const numero = new Intl.NumberFormat("pt-BR");

/** Condições da promoção, iguais para o Parceiro que cria e para a equipe que aprova. */
export function ResumoDaPromocao({ oferta }: { oferta: OfertaNaLista }) {
  return (
    <>
      <p>
        {nomeDaCategoria(oferta.categoria)}, {oferta.desconto}% de desconto
      </p>
      <p>
        {oferta.vencida ? "Venceu em" : "Vale até"} {formatarData(oferta.fim)}
      </p>
      <p>
        Até {numero.format(oferta.limitePorPessoa)} por pessoa, {numero.format(oferta.limiteTotal)} no total
      </p>
      <p>Lojas: {oferta.lojas.join("; ")}</p>
    </>
  );
}
