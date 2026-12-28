import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import type { ContextoRh } from "../../src/acesso/contexto";
import { encerrarBanco } from "../../src/banco/conexao";
import { desligarColaborador } from "../../src/colaboradores/desligar";
import { buscarFicha, conferirCpf, corrigirCpf } from "../../src/colaboradores/ficha";
import { cadastrarColaborador, corrigirEmail } from "../../src/colaboradores/importar";
import { buscarMinhaEmpresa } from "../../src/empresas/minha-empresa";
import { cpfDeTeste } from "../apoio/cpf";
import { apagarDados, AURORA, BRISA, criarDados } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const RH: ContextoRh = { papel: "rh", usuarioId: AURORA.rh, empresaId: AURORA.empresa };
const ANA = { email: "ana@aurora.example", cpf: cpfDeTeste(2001) };
const BIA = { email: "bia@aurora.example", cpf: cpfDeTeste(2002) };
const NOVO = cpfDeTeste(2003);

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.SITE_URL = "http://localhost:3000";
  process.env.CPF_SEGREDO = "segredo-usado-somente-nos-testes-1111";
  process.env.EMAIL_PASTA_LOCAL = await mkdtemp(path.join(tmpdir(), "vantae-ficha-"));
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await cadastrarColaborador(RH, ANA);
  await cadastrarColaborador(RH, BIA);
  await dono.query("DELETE FROM registro_auditoria");
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
  await rm(process.env.EMAIL_PASTA_LOCAL!, { recursive: true, force: true });
});

const idDe = async (email: string): Promise<string> =>
  (await dono.query("SELECT id FROM colaborador WHERE email = $1", [email])).rows[0].id;
const tudo = async () => (await dono.query("SELECT * FROM colaborador ORDER BY id")).rows;

it("confere o CPF digitado com o do cadastro, com ou sem pontuação, sem mudar nada", async () => {
  const id = await idDe(ANA.email);
  const antes = await tudo();
  expect(await conferirCpf(RH, id, ANA.cpf)).toBe("confere");
  expect(await conferirCpf(RH, id, ANA.cpf.replace(/(...)(...)(...)(..)/, "$1.$2.$3-$4"))).toBe("confere");
  expect(await conferirCpf(RH, id, BIA.cpf)).toBe("diferente");
  expect(await conferirCpf(RH, id, "12a")).toBe("invalido");
  expect(await tudo()).toEqual(antes);
});

it("corrige o CPF, registra quem mudou e recusa o de outra pessoa", async () => {
  const id = await idDe(ANA.email);
  expect(await corrigirCpf(RH, id, NOVO)).toBe("corrigido");
  expect(await conferirCpf(RH, id, NOVO)).toBe("confere");
  expect(await corrigirCpf(RH, id, BIA.cpf)).toBe("de_outra_pessoa");
  expect(await corrigirCpf(RH, id, "12a")).toBe("invalido");
  expect(await conferirCpf(RH, id, NOVO)).toBe("confere");
  const { rows } = await dono.query("SELECT ator, acao, alvo_id FROM registro_auditoria");
  expect(rows).toEqual([{ ator: `rh:${AURORA.rh}`, acao: "colaborador.cpf_corrigido", alvo_id: id }]);
});

it("o e-mail novo espera a confirmação da pessoa, e informar o atual cancela o pedido", async () => {
  const id = await idDe(ANA.email);
  expect(await corrigirEmail(RH, id, " Ana.Nova@aurora.example ")).toEqual({ ok: true, situacao: "a_confirmar" });
  expect(await buscarFicha(RH, id)).toMatchObject({ email: ANA.email, desligada: false, emailNovo: "ana.nova@aurora.example" });
  expect(await corrigirEmail(RH, id, BIA.email)).toMatchObject({ ok: false });
  expect(await corrigirEmail(RH, id, "sem-arroba")).toMatchObject({ ok: false });
  expect(await corrigirEmail(RH, id, ANA.email)).toEqual({ ok: true, situacao: "igual" });
  expect((await buscarFicha(RH, id))?.emailNovo).toBeNull();
});

it("quem foi desligado não tem o cadastro alterado", async () => {
  const id = await idDe(ANA.email);
  await desligarColaborador(RH, id);
  const antes = await tudo();
  expect(await corrigirCpf(RH, id, NOVO)).toBe("nao_encontrada");
  expect(await corrigirEmail(RH, id, "outra@aurora.example")).toMatchObject({ ok: false });
  expect(await tudo()).toEqual(antes);
});

it.each([
  ["de outra empresa", BRISA.colaborador],
  ["malformado", "' OR true --"],
])("id %s não é encontrado nem alterado", async (_, id) => {
  const antes = await tudo();
  expect(await buscarFicha(RH, id)).toBeNull();
  expect(await conferirCpf(RH, id, NOVO)).toBe("nao_encontrada");
  expect(await corrigirCpf(RH, id, NOVO)).toBe("nao_encontrada");
  expect(await corrigirEmail(RH, id, "outra@aurora.example")).toBeNull();
  expect(await tudo()).toEqual(antes);
});

it("os dados da empresa contam só a própria empresa", async () => {
  await desligarColaborador(RH, await idDe(BIA.email));
  expect(await buscarMinhaEmpresa(RH)).toEqual({
    nome: "Empresa Aurora",
    cnpj: "TESTEAURORA000",
    emailsDoRh: ["rh@aurora.example"],
    comAcesso: 2,
    desligadas: 1,
    emailsAConfirmar: 1,
  });
});
