import { describe, expect, it } from "vitest";
import { cpfDeTeste } from "../../testes/apoio/cpf";
import { normalizarCpf } from "./cpf";
import { lerEnvioDaFolha, lerPlanilha } from "./ler-planilha";

const ANA = cpfDeTeste(123456);
const BIA = cpfDeTeste(234567);
const ler = (texto: string) => lerPlanilha(new TextEncoder().encode(texto));
const comPontos = (cpf: string) => cpf.replace(/(.{3})(.{3})(.{3})(.{2})/, "$1.$2.$3-$4");

describe("normalizarCpf", () => {
  it("aceita com e sem pontuação e repõe os zeros que o Excel remove", () => {
    expect(normalizarCpf(comPontos(ANA))).toBe(ANA);
    expect(ANA.startsWith("00")).toBe(true);
    expect(normalizarCpf(String(Number(ANA)))).toBe(ANA);
  });

  it("aceita qualquer sequência de até 11 números, completada com zeros", () => {
    expect(normalizarCpf("123")).toBe("00000000123");
    expect(normalizarCpf("1".repeat(11))).toBe("1".repeat(11));
  });

  it("recusa letras, vazio e número comprido demais", () => {
    for (const texto of ["abc", "", "12a", `${ANA}0`]) expect(normalizarCpf(texto)).toBeNull();
  });
});

describe("lerPlanilha", () => {
  it.each([";", ",", "\t"])("lê colunas separadas por %j, em qualquer ordem", (s) => {
    expect(ler(`CPF${s}E-mail\r\n${comPontos(ANA)}${s} ANA@aurora.example \r\n\r\n`)).toEqual({
      ok: true,
      validas: [{ linha: 2, email: "ana@aurora.example", cpf: ANA, matricula: null }],
      comErro: [],
      colunasIgnoradas: 0,
    });
  });

  it("lê aspas, marca inicial do UTF-8 e o formato antigo do Excel", () => {
    expect(ler(`\uFEFF"email";"cpf"\n"ana@aurora.example";"${ANA}"`)).toMatchObject({ validas: [{ linha: 2 }] });
    const antigo = Uint8Array.from(`email;cpf;função\nana@aurora.example;${ANA};Gerência`, (letra) => letra.charCodeAt(0));
    expect(lerPlanilha(antigo)).toMatchObject({ validas: [{ linha: 2 }], colunasIgnoradas: 1 });
  });

  it("aponta a linha e o motivo, sem repetir o conteúdo", () => {
    const planilha = ler(
      ["email;cpf", `ana@aurora.example;${ANA}`, `sem-arroba;${BIA}`, "bia@aurora.example;12a", ";", "x;y",
        `outra@aurora.example;${ANA}`, `ana@aurora.example;${BIA}`].join("\n"),
    );
    expect(planilha).toMatchObject({
      validas: [{ linha: 2 }],
      comErro: [
        { linha: 3, motivo: "E-mail inválido." },
        { linha: 4, motivo: "CPF inválido." },
        { linha: 6, motivo: "E-mail e CPF inválidos." },
        { linha: 7, motivo: "Repete o e-mail ou o CPF da linha 2." },
        { linha: 8, motivo: "Repete o e-mail ou o CPF da linha 2." },
      ],
    });
  });

  it.each([
    ["vazio", "", "vazio"],
    ["sem títulos", `ana@aurora.example;${ANA}`, "primeira linha"],
    ["só títulos", "email;cpf\n", "nenhuma pessoa"],
    ["do Excel", "PK\u0003\u0004", "Salvar como"],
    ["grande demais", "x".repeat(901 * 1024), "900 KB"],
  ])("explica o que fazer com arquivo %s", (_, texto, trecho) => {
    const planilha = ler(texto);
    expect(planilha.ok).toBe(false);
    expect(planilha).toHaveProperty("motivo", expect.stringContaining(trecho));
    expect(JSON.stringify(planilha)).not.toContain(ANA);
  });
});

describe("lerEnvioDaFolha", () => {
  const lerFolha = (texto: string) => lerEnvioDaFolha(new TextEncoder().encode(texto));

  it("separa quem saiu e aceita o título com acento", () => {
    expect(lerFolha(`cpf;email;Situação;setor\n${ANA};ana@aurora.example;Ativo;x\n${BIA};;DESLIGADO;x`)).toEqual({
      ok: true,
      validas: [{ linha: 2, email: "ana@aurora.example", cpf: ANA, matricula: null }],
      desligar: [BIA],
      comErro: [],
      colunasIgnoradas: 1,
    });
  });

  it("sem a coluna de situação, ninguém é desligado", () => {
    expect(lerFolha(`email;cpf\n;${ANA}`)).toMatchObject({ validas: [{ cpf: ANA }], desligar: [] });
  });
});
