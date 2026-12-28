import { describe, expect, it } from "vitest";
import { hojeEmSaoPaulo } from "@/comum/formatar";
import { validarOferta, type CamposDaOferta } from "./validar";

const HOJE = "2027-02-10";
const CERTO: CamposDaOferta = {
  titulo: " 10%  no almoço ",
  categoria: "alimentacao",
  tipo: "percentual",
  desconto: "10%",
  descontoEmReais: "",
  leve: "",
  pague: "",
  beneficio: "",
  cashback: "",
  validade: "2027-02-28",
  limiteTotal: "100",
  limitePorPessoa: "2",
  descricao: "",
  naoValePara: "",
  precoInicial: "",
  forma: "cupom",
  codigoPromocional: "",
  imagemDescricao: "",
  etiquetas: "",
  publica: "",
  tituloBusca: "",
  descricaoBusca: "",
};
const erros = (mudanca: Partial<CamposDaOferta>) => {
  const resultado = validarOferta({ ...CERTO, ...mudanca }, HOJE);
  return resultado.ok ? {} : resultado.erros;
};

describe("validarOferta", () => {
  it("o preço inicial é opcional, mas não pode estar errado", () => {
    expect(validarOferta({ ...CERTO, precoInicial: "R$ 29,90" }, HOJE)).toMatchObject({ oferta: { precoInicialCentavos: 29_90 } });
    for (const precoInicial of ["0", "-5", "vinte"]) expect(erros({ precoInicial })).toEqual({ precoInicial: "invalido" });
  });

  it("aceita a promoção completa e converte os números", () => {
    expect(validarOferta(CERTO, HOJE)).toEqual({
      ok: true,
      oferta: {
        titulo: "10% no almoço",
        categoria: "alimentacao",
        tipo: "percentual",
        desconto: 10,
        descontoCentavos: null,
        leve: null,
        pague: null,
        beneficio: null,
        cashback: null,
        validade: "2027-02-28",
        limiteTotal: 100,
        limitePorPessoa: 2,
        descricao: "",
        naoValePara: "",
        precoInicialCentavos: null,
        forma: "cupom",
        codigoPromocional: null,
        imagemDescricao: "",
        etiquetas: [],
        publica: false,
        tituloBusca: "",
        descricaoBusca: "",
      },
    });
  });

  it("exige todos os campos", () => {
    const vazio = { ...CERTO, titulo: "", categoria: "", desconto: "", validade: "", limiteTotal: "", limitePorPessoa: "" };
    expect(erros(vazio)).toEqual({
      titulo: "invalido",
      categoria: "invalido",
      desconto: "invalido",
      validade: "invalido",
      limiteTotal: "invalido",
      limitePorPessoa: "invalido",
    });
  });

  it("recusa validade no passado, mas aceita hoje", () => {
    expect(erros({ validade: "2027-02-09" })).toEqual({ validade: "passado" });
    expect(erros({ validade: HOJE })).toEqual({});
    expect(erros({ validade: "2027-02-30" })).toEqual({ validade: "invalido" });
  });

  it.each(["0", "101", "-5", "7,5", "dez"])("recusa desconto de %s", (desconto) => {
    expect(erros({ desconto })).toEqual({ desconto: "invalido" });
  });

  it("recusa limite por pessoa maior que o total e categoria fora da lista", () => {
    expect(erros({ limitePorPessoa: "101" })).toEqual({ limitePorPessoa: "acima_do_total" });
    expect(erros({ categoria: "qualquer" })).toEqual({ categoria: "invalido" });
  });

  it("com código promocional, exige o código e entrega um por pessoa", () => {
    expect(erros({ forma: "codigo" })).toEqual({ codigoPromocional: "invalido" });
    expect(erros({ forma: "codigo", codigoPromocional: "VANTAE 15" })).toEqual({ codigoPromocional: "invalido" });
    expect(validarOferta({ ...CERTO, forma: "codigo", codigoPromocional: " VANTAE15 ", limitePorPessoa: "" }, HOJE)).toMatchObject({
      oferta: { codigoPromocional: "VANTAE15", limitePorPessoa: 1 },
    });
    // Código digitado antes de voltar para o cupom do clube não é guardado.
    expect(validarOferta({ ...CERTO, codigoPromocional: "VANTAE15" }, HOJE)).toMatchObject({ oferta: { codigoPromocional: null } });
    expect(erros({ forma: "outra" })).toEqual({ forma: "invalido" });
  });

  it("limpa as etiquetas e recusa o que passa do tamanho", () => {
    expect(validarOferta({ ...CERTO, etiquetas: "#Pizza, família ,, pizza" }, HOJE)).toMatchObject({
      oferta: { etiquetas: ["pizza", "família"] },
    });
    expect(erros({ etiquetas: "a,b,c,d,e,f,g,h,i" })).toEqual({ etiquetas: "invalido" });
    expect(erros({ etiquetas: "x".repeat(31), tituloBusca: "x".repeat(61), descricaoBusca: "x".repeat(161) })).toEqual({
      etiquetas: "invalido",
      tituloBusca: "invalido",
      descricaoBusca: "invalido",
    });
  });
});

it("hoje segue o relógio de São Paulo, não o de UTC", () => {
  expect(hojeEmSaoPaulo(new Date("2027-01-05T02:59:59Z"))).toBe("2027-01-04");
  expect(hojeEmSaoPaulo(new Date("2027-01-05T03:00:00Z"))).toBe("2027-01-05");
});
