import { describe, expect, it } from "vitest";
import { hojeEmSaoPaulo } from "@/comum/formatar";
import { validarOferta, type CamposDaOferta } from "./validar";

const HOJE = "2027-02-10";
const CERTO: CamposDaOferta = {
  titulo: " 10%  no almoço ",
  categoria: "alimentacao",
  desconto: "10%",
  validade: "2027-02-28",
  limiteTotal: "100",
  limitePorPessoa: "2",
};
const erros = (mudanca: Partial<CamposDaOferta>) => {
  const resultado = validarOferta({ ...CERTO, ...mudanca }, HOJE);
  return resultado.ok ? {} : resultado.erros;
};

describe("validarOferta", () => {
  it("aceita a promoção completa e converte os números", () => {
    expect(validarOferta(CERTO, HOJE)).toEqual({
      ok: true,
      oferta: {
        titulo: "10% no almoço",
        categoria: "alimentacao",
        desconto: 10,
        validade: "2027-02-28",
        limiteTotal: 100,
        limitePorPessoa: 2,
      },
    });
  });

  it("exige todos os campos", () => {
    const vazio = { titulo: "", categoria: "", desconto: "", validade: "", limiteTotal: "", limitePorPessoa: "" };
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
});

it("hoje segue o relógio de São Paulo, não o de UTC", () => {
  expect(hojeEmSaoPaulo(new Date("2027-01-05T02:59:59Z"))).toBe("2027-01-04");
  expect(hojeEmSaoPaulo(new Date("2027-01-05T03:00:00Z"))).toBe("2027-01-05");
});
