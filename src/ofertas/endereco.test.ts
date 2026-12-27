import { expect, it } from "vitest";
import { enderecoPublico, idDoEndereco } from "./endereco";

const id = "dddddddd-0000-4000-8000-000000000001";

it("põe o nome da promoção no endereço e reencontra o id", () => {
  const endereco = enderecoPublico({ id, titulo: "15% no almoço: pão & café!" });
  expect(endereco).toBe(`/promocao/15-no-almoco-pao-cafe-${id}`);
  expect(idDoEndereco(endereco)).toBe(id);
  expect(enderecoPublico({ id, titulo: "!!!" })).toBe(`/promocao/${id}`);
  expect(idDoEndereco("15-no-almoco")).toBeNull();
});
