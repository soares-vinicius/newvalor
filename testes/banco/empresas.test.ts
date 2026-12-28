import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it, vi } from "vitest";
import type { ContextoAdmin } from "../../src/acesso/contexto";
import { encerrarBanco } from "../../src/banco/conexao";
import { cadastrarEmpresa } from "../../src/empresas/cadastrar-empresa";
import { reenviarConvite } from "../../src/empresas/convite";
import { listarEmpresas } from "../../src/empresas/listar-empresas";
import { ADMIN, apagarDados, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const IPE = { nome: "Empresa Ipê", cnpj: "11.222.333/0001-81", emailDoRh: "RH@ipe.example ", preco: "" };
const OUTRO_CNPJ = "12.ABC.345/01DE-35";
let pasta: string;

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.BANCO_URL_ADMIN = inject("urlAdmin");
  process.env.SITE_URL = "http://localhost:3000";
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  pasta = await mkdtemp(path.join(tmpdir(), "emails-"));
  process.env.EMAIL_PASTA_LOCAL = pasta;
  return () => rm(pasta, { recursive: true });
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

const convites = async () =>
  (await readFile(path.join(pasta, "caixa.jsonl"), "utf8").catch(() => ""))
    .split("\n")
    .filter(Boolean)
    .map((linha) => JSON.parse(linha) as { para: string; texto: string });

it("cadastra a empresa, dá acesso ao RH, convida e registra quem fez", async () => {
  expect(await cadastrarEmpresa(ADMIN, IPE)).toEqual({ ok: true, conviteEnviado: true });
  const [empresa] = await listarEmpresas(ADMIN);
  expect(empresa).toMatchObject({ nome: "Empresa Ipê", cnpj: "11222333000181", emailDoRh: "rh@ipe.example" });
  expect(await convites()).toEqual([
    expect.objectContaining({ para: "rh@ipe.example", texto: expect.stringContaining("http://localhost:3000/entrar") }),
  ]);
  const { rows } = await dono.query("SELECT ator, acao, alvo_id FROM registro_auditoria");
  expect(rows).toEqual([{ ator: `admin:${ADMIN.usuarioId}`, acao: "empresa.cadastrada", alvo_id: empresa!.id }]);
});

it("recusa CNPJ inválido e mostra todos os campos com problema de uma vez", async () => {
  expect(await cadastrarEmpresa(ADMIN, { nome: " ", cnpj: "11.222.333/0001-82", emailDoRh: "rh@", preco: "" })).toEqual({
    ok: false,
    erros: { nome: "invalido", cnpj: "invalido", emailDoRh: "invalido" },
  });
  expect(await listarEmpresas(ADMIN)).toEqual([]);
});

it("recusa CNPJ repetido, mesmo escrito de outro jeito e em cadastros simultâneos", async () => {
  const respostas = await Promise.all([
    cadastrarEmpresa(ADMIN, IPE),
    cadastrarEmpresa(ADMIN, { nome: "Outra", cnpj: "11222333000181", emailDoRh: "rh@outra.example", preco: "" }),
  ]);
  expect(respostas).toContainEqual({ ok: true, conviteEnviado: true });
  expect(respostas).toContainEqual({ ok: false, erros: { cnpj: "repetido" } });
  expect(await convites()).toHaveLength(1);
});

it("recusa e-mail que já tem acesso, sem deixar empresa pela metade", async () => {
  await cadastrarEmpresa(ADMIN, IPE);
  expect(await cadastrarEmpresa(ADMIN, { ...IPE, nome: "Outra", cnpj: OUTRO_CNPJ })).toEqual({
    ok: false,
    erros: { emailDoRh: "repetido" },
  });
  expect(await listarEmpresas(ADMIN)).toHaveLength(1);
});

it("se o convite falha, a empresa fica e o convite pode ser reenviado", async () => {
  const erro = vi.spyOn(console, "error").mockImplementation(() => {});
  process.env.EMAIL_PASTA_LOCAL = "/dev/null/impossivel";
  expect(await cadastrarEmpresa(ADMIN, IPE)).toEqual({ ok: true, conviteEnviado: false });
  expect(erro.mock.calls.join()).not.toContain("ipe.example");
  erro.mockRestore();

  process.env.EMAIL_PASTA_LOCAL = pasta;
  const [empresa] = await listarEmpresas(ADMIN);
  expect(await reenviarConvite(ADMIN, empresa!.id)).toBe(true);
  expect(await convites()).toHaveLength(1);
  expect(await reenviarConvite(ADMIN, "nao-existe")).toBe(false);
});

it.each([RH_AURORA, PESSOA_AURORA])("o banco impede $papel de cadastrar empresa", async (contexto) => {
  const tentativa = cadastrarEmpresa(contexto as unknown as ContextoAdmin, IPE);
  await expect(tentativa).rejects.toMatchObject({ code: "42501" });
});
