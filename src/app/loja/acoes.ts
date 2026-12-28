"use server";

import { formatarCentavos, formatarDataEHora, lerCentavos } from "@/comum/formatar";
import { campo } from "@/comum/formulario";
import { descreverVantagem } from "@/ofertas/vantagem";
import { validarCupom, type RecusaDoCaixa } from "@/cupons/validar";

type Dados = Record<"loja" | "cupom" | "compra", string>;
export type EstadoDoCaixa = {
  dados: Dados;
  erros: Partial<Dados>;
  /** Sem valores quando a vantagem não depende da compra. No cashback, a pessoa paga tudo e não há economia. */
  aceito?: { titulo: string; vantagem: string; valores: { compra: string; economia: string | null; cobrar: string } | null };
};

const TEXTOS: Record<RecusaDoCaixa, string> = {
  loja_desconhecida: "O código da loja não confere. Peça o código atual a quem cuida da marca.",
  bloqueado: "Foram muitos cupons errados nesta loja. Espere 15 minutos e tente de novo.",
  cupom_usado: "Este cupom já foi usado",
  cupom_vencido: "Este cupom venceu. A pessoa pode gerar outro, se a promoção ainda valer.",
  cupom_cancelado: "Este cupom foi cancelado e não vale mais.",
  loja_nao_participa: "Este cupom não vale nesta loja.",
  cupom_inexistente: "Não encontramos este cupom. Confira o código.",
  valor_invalido: "Digite o valor da compra. Exemplo: 84,90",
};

const CAMPO_DO_ERRO: Partial<Record<RecusaDoCaixa, keyof Dados>> = { loja_desconhecida: "loja", valor_invalido: "compra" };

export async function validar(_: EstadoDoCaixa, formulario: FormData): Promise<EstadoDoCaixa> {
  const dados = { loja: campo(formulario, "loja"), cupom: campo(formulario, "cupom"), compra: campo(formulario, "compra") };
  const semCompra = !dados.compra.trim();
  const compra = lerCentavos(dados.compra);
  const erros: Partial<Dados> = {
    ...(!dados.loja.trim() && { loja: "Digite o código da loja." }),
    ...(!dados.cupom.trim() && { cupom: "Digite o código do cupom." }),
    ...(!semCompra && compra === null && { compra: TEXTOS.valor_invalido }),
  };
  if (Object.keys(erros).length > 0) return { dados, erros };

  const resultado = await validarCupom(dados.loja, dados.cupom, compra);
  if (!resultado.ok) {
    const { motivo, usadoEm } = resultado;
    const texto = motivo === "cupom_usado" ? `${TEXTOS[motivo]}${usadoEm ? ` em ${formatarDataEHora(usadoEm)}` : ""}.` : TEXTOS[motivo];
    return { dados, erros: { [CAMPO_DO_ERRO[motivo] ?? "cupom"]: texto } };
  }
  const { titulo, economia } = resultado;
  return {
    // O código da loja fica no campo para o próximo cliente.
    dados: { loja: dados.loja, cupom: "", compra: "" },
    erros: {},
    aceito: {
      titulo,
      vantagem: descreverVantagem(resultado),
      valores:
        compra === null || (economia === null && resultado.tipo !== "cashback")
          ? null
          : {
              compra: formatarCentavos(compra),
              economia: economia === null ? null : formatarCentavos(economia),
              cobrar: formatarCentavos(compra - (economia ?? 0)),
            },
    },
  };
}
