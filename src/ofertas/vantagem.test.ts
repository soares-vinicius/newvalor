import { expect, it } from "vitest";
import { validarOferta, type CamposDaOferta } from "./validar";
import { descreverVantagem } from "./vantagem";

const CAMPOS: CamposDaOferta = {
  titulo: "Promoção", categoria: "outros", tipo: "", desconto: "", descontoEmReais: "", leve: "", pague: "", beneficio: "", cashback: "",
  validade: "2027-02-28", limiteTotal: "10", limitePorPessoa: "1", descricao: "", naoValePara: "", precoInicial: "", forma: "cupom", codigoPromocional: "",
  imagemDescricao: "", etiquetas: "", publica: "", tituloBusca: "", descricaoBusca: "",
};
const validar = (mudanca: Partial<CamposDaOferta>) => validarOferta({ ...CAMPOS, ...mudanca }, "2027-02-10");

it.each([
  [{ tipo: "percentual", desconto: "15" }, "15% de desconto"],
  [{ tipo: "valor", descontoEmReais: "R$ 1.020,50" }, "R$\u00a01.020,50 de desconto"],
  [{ tipo: "leve_pague", leve: "3", pague: "2" }, "Leve 3, pague 2"],
  [{ tipo: "brinde", beneficio: " 1  café " }, "Brinde: 1 café"],
  [{ tipo: "frete_gratis" }, "Frete grátis"],
  [{ tipo: "servico", beneficio: "avaliação física" }, "Serviço exclusivo: avaliação física"],
  [{ tipo: "cashback", cashback: "10%" }, "10% de cashback"],
])("aceita e descreve %o", (campos, texto) => {
  const resultado = validar(campos);
  expect(resultado.ok && descreverVantagem(resultado.oferta)).toBe(texto);
});

it.each([
  [{ tipo: "outro" }, { tipo: "invalido" }],
  [{ tipo: "valor", descontoEmReais: "0" }, { descontoEmReais: "invalido" }],
  [{ tipo: "leve_pague" }, { leve: "invalido", pague: "invalido" }],
  [{ tipo: "leve_pague", leve: "1", pague: "1" }, { leve: "invalido" }],
  [{ tipo: "leve_pague", leve: "2", pague: "2" }, { pague: "nao_menor" }],
  [{ tipo: "brinde", beneficio: " " }, { beneficio: "invalido" }],
  [{ tipo: "cashback", cashback: "101" }, { cashback: "invalido" }],
  [{ tipo: "cashback", cashback: "10", forma: "codigo", codigoPromocional: "NEXO10" }, { tipo: "so_com_cupom" }],
  [{ tipo: "servico", beneficio: "x".repeat(81) }, { beneficio: "invalido" }],
])("recusa %o", (campos, erros) => {
  expect(validar(campos)).toEqual({ ok: false, erros });
});

it("ignora o que ficou digitado em outro tipo", () => {
  expect(validar({ tipo: "frete_gratis", desconto: "abc", leve: "2", beneficio: "1 café" })).toMatchObject({
    oferta: { desconto: null, leve: null, beneficio: null },
  });
});
