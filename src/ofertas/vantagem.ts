import { formatarCentavos } from "@/comum/formatar";

/** Os mesmos de tipo_de_oferta, no banco, na ordem em que o Parceiro escolhe. */
export const TIPOS = [
  { valor: "percentual", rotulo: "Desconto em %" },
  { valor: "valor", rotulo: "Desconto em reais" },
  { valor: "leve_pague", rotulo: "Leve mais, pague menos" },
  { valor: "brinde", rotulo: "Brinde" },
  { valor: "frete_gratis", rotulo: "Frete grátis" },
  { valor: "servico", rotulo: "Serviço exclusivo" },
] as const;
export type TipoDeOferta = (typeof TIPOS)[number]["valor"];

/** O que a pessoa ganha. Cada tipo preenche só os seus dados; o resto é null. */
export type Vantagem = {
  tipo: TipoDeOferta;
  /** Em %. */
  desconto: number | null;
  descontoCentavos: number | null;
  leve: number | null;
  pague: number | null;
  /** O brinde ou o serviço. */
  beneficio: string | null;
};

/** As colunas de Vantagem, de "oferta" ou de "cupom", com o apelido que a tabela tem na consulta. */
export const colunasDaVantagem = (tabela: string) =>
  `${tabela}.tipo, ${tabela}.desconto_percent AS desconto, ${tabela}.desconto_centavos AS "descontoCentavos",
   ${tabela}.leve, ${tabela}.pague, ${tabela}.beneficio`;

/** O que a busca lê: o nome do tipo como a pessoa vê, o brinde ou serviço e os números do "leve e pague". */
export const textoDaVantagem = (tabela: string) =>
  `CASE ${tabela}.tipo ${TIPOS.map(({ valor, rotulo }) => `WHEN '${valor}' THEN '${rotulo}'`).join(" ")} END,
   ${tabela}.beneficio, ${tabela}.leve, ${tabela}.pague`;

/** O mesmo texto em todas as telas, como "15% de desconto" ou "Leve 3, pague 2". */
export function descreverVantagem({ tipo, desconto, descontoCentavos, leve, pague, beneficio }: Vantagem): string {
  switch (tipo) {
    case "percentual":
      return `${desconto}% de desconto`;
    case "valor":
      return `${formatarCentavos(descontoCentavos ?? 0)} de desconto`;
    case "leve_pague":
      return `Leve ${leve}, pague ${pague}`;
    case "brinde":
      return `Brinde: ${beneficio}`;
    case "frete_gratis":
      return "Frete grátis";
    case "servico":
      return `Serviço exclusivo: ${beneficio}`;
  }
}
