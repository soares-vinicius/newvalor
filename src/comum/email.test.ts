import { expect, it } from "vitest";
import { normalizarEmail } from "./email";

it("aceita e-mail comum, em minúsculas e sem espaços nas pontas", () => {
  expect(normalizarEmail(" Ana@Aurora.example ")).toBe("ana@aurora.example");
});

it.each(["", "ana", "ana@aurora", "a b@x.example", "a\0b@x.example", "https://mal.example/entrar?x=@a.co", "ana@a.co/entrar", "ana@a..co", "ab@x.exam\0ple"])("recusa %j", (digitado) => {
  expect(normalizarEmail(digitado)).toBeNull();
});
