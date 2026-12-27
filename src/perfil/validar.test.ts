import { expect, it } from "vitest";
import { formatarCep, formatarTelefone, normalizarTelefone, validarPerfil, type DadosDoPerfil } from "./validar";

const VAZIO: DadosDoPerfil = {
  nome: "", telefone: "", cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "",
};

it("tudo é opcional", () => {
  expect(validarPerfil(VAZIO)).toEqual({ ok: true, dados: VAZIO });
  expect(validarPerfil({ ...VAZIO, nome: "  ", cep: " " })).toEqual({ ok: true, dados: VAZIO });
});

it("limpa espaços, telefone e CEP", () => {
  const digitado = { ...VAZIO, nome: " Ana   d'Ávila ", telefone: "+55 (11) 91234-5678", cep: "01001-000", numero: "S/N", uf: "SP" };
  expect(validarPerfil(digitado)).toEqual({
    ok: true,
    dados: { ...digitado, nome: "Ana d'Ávila", telefone: "11912345678", cep: "01001000" },
  });
});

it.each([
  ["nome", "Ana 123"],
  ["nome", "a".repeat(121)],
  ["telefone", "91234-5678"],
  ["telefone", "ligue para mim"],
  ["cep", "0100"],
  ["numero", "12345678901"],
  ["rua", "a".repeat(121)],
  ["uf", "XX"],
] as const)("recusa %s: %s", (campo, valor) => {
  expect(validarPerfil({ ...VAZIO, [campo]: valor })).toEqual({ ok: false, erros: { [campo]: expect.any(String) } });
});

it("lê e mostra telefone fixo, celular e CEP", () => {
  expect(normalizarTelefone("(55) 3222-1234")).toBe("5532221234"); // o DDD 55 existe
  expect(formatarTelefone("5532221234")).toBe("(55) 3222-1234");
  expect(formatarTelefone("11912345678")).toBe("(11) 91234-5678");
  expect(formatarCep("01001000")).toBe("01001-000");
});
