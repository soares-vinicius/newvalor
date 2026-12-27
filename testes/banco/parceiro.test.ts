import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import type { ContextoAdmin, ContextoParceiro } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { buscarContexto } from "../../src/entrada/contexto";
import { protegerCodigo } from "../../src/lojas/codigo";
import { cadastrarLoja, listarLojas, trocarCodigo } from "../../src/lojas/lojas";
import { reenviarConvite } from "../../src/marcas/convite";
import { buscarNomeDaMarca, cadastrarMarca, listarMarcas, mudarSituacao } from "../../src/marcas/marcas";
import { ADMIN, apagarDados, criarDados, MARCA, PARCEIRO, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const entrada = new pg.Pool({ connectionString: inject("urlEntrada"), max: 1 });
const OUTRA_MARCA = "cccccccc-0000-4000-8000-000000000009";
const LOJA_ALHEIA = "cccccccc-0000-4000-8000-000000000008";
let pasta: string;

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.BANCO_URL_ADMIN = inject("urlAdmin");
  process.env.BANCO_URL_PARCEIRO = inject("urlParceiro");
  process.env.SITE_URL = "http://localhost:3000";
  process.env.LOJA_SEGREDO = "segredo-usado-somente-nos-testes-2222";
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("INSERT INTO usuario (id, email, papel, marca_id) VALUES ($1, 'parceiro@mercado.example', 'parceiro', $2)", [
    PARCEIRO.usuarioId,
    MARCA,
  ]);
  await dono.query(`INSERT INTO marca (id, nome) VALUES ('${OUTRA_MARCA}', 'Outra Marca');
    INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) VALUES ('${LOJA_ALHEIA}', '${OUTRA_MARCA}', 'Alheia', 'Santos', 'alheio');
    DELETE FROM registro_auditoria`);
  pasta = await mkdtemp(path.join(tmpdir(), "emails-"));
  process.env.EMAIL_PASTA_LOCAL = pasta;
  return () => rm(pasta, { recursive: true });
});
afterAll(async () => {
  await encerrarBanco();
  await entrada.end();
  await apagarDados(dono);
  await dono.end();
});

const caixa = async () => readFile(path.join(pasta, "caixa.jsonl"), "utf8").catch(() => "");
const acoes = async () => (await dono.query("SELECT ator, acao FROM registro_auditoria ORDER BY id")).rows;
const usuarioDe = async (email: string) => (await dono.query("SELECT id FROM usuario WHERE email = $1", [email])).rows[0].id;

it("a equipe cadastra a marca, e o Parceiro convidado entra preso a ela", async () => {
  expect(await cadastrarMarca(ADMIN, { nome: "  Cantina   Exemplo ", cnpj: "11.222.333/0001-81", emailDoParceiro: "Dono@cantina.example" })).toEqual({
    ok: true,
    conviteEnviado: true,
  });
  const marca = (await listarMarcas(ADMIN)).find(({ nome }) => nome === "Cantina Exemplo")!;
  expect(marca).toMatchObject({ cnpj: "11222333000181", ativa: true, emailDoParceiro: "dono@cantina.example", lojas: 0 });
  expect(await caixa()).toContain("http://localhost:3000/entrar");
  expect(await acoes()).toEqual([{ ator: `admin:${ADMIN.usuarioId}`, acao: "marca.cadastrada" }]);

  const usuarioId = await usuarioDe("dono@cantina.example");
  expect(await buscarContexto(entrada, usuarioId)).toEqual({ papel: "parceiro", usuarioId, marcaId: marca.id });
});

it("recusa nome e e-mail inválidos ou repetidos, sem deixar marca pela metade", async () => {
  const erros = async (nome: string, emailDoParceiro: string, cnpj = "11.222.333/0001-81") =>
    (await cadastrarMarca(ADMIN, { nome, cnpj, emailDoParceiro })) as { erros?: unknown };
  expect((await erros(" ", "x", "11.222.333/0001-82")).erros).toEqual({ nome: "invalido", cnpj: "invalido", emailDoParceiro: "invalido" });
  expect((await erros("MERCADO exemplo", "novo@mercado.example")).erros).toEqual({ nome: "repetido" });
  expect((await erros("Nova", "rh@aurora.example")).erros).toEqual({ emailDoParceiro: "repetido" });
  expect(await listarMarcas(ADMIN)).toHaveLength(2);
  expect(await caixa()).toBe("");
});

it("o Parceiro vê só a própria marca e não alcança empresas, pessoas nem cupons", async () => {
  expect(await buscarNomeDaMarca(PARCEIRO)).toBe("Mercado Exemplo");
  expect(await listarLojas(PARCEIRO)).toEqual([]);
  const linhas = (sql: string) => comContexto(PARCEIRO, (banco) => banco.query(sql));
  expect((await linhas("SELECT nome FROM marca")).rows).toEqual([{ nome: "Mercado Exemplo" }]);
  expect((await linhas("SELECT nome FROM loja")).rows).toEqual([]);

  const { rows } = await dono.query<{ tabela: string }>(
    "SELECT relname AS tabela FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'",
  );
  const DO_PARCEIRO = ["marca", "loja", "oferta", "oferta_loja", "imagem_da_oferta"];
  const outras = rows.map(({ tabela }) => tabela).filter((tabela) => !DO_PARCEIRO.includes(tabela));
  expect(outras).toEqual(expect.arrayContaining(["empresa", "usuario", "colaborador", "cupom", "registro_auditoria"]));
  for (const tabela of outras) await expect(linhas(`SELECT 1 FROM "${tabela}"`), tabela).rejects.toMatchObject({ code: "42501" });
});

it("a loja tem cidade e um código, que só aparece uma vez e fica protegido no banco", async () => {
  const resposta = await cadastrarLoja(PARCEIRO, { nome: "Centro", cidade: " São  Paulo " });
  if (!resposta.ok) throw new Error("a loja deveria ter sido criada");
  expect(resposta.codigo).toMatch(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  const [loja] = await listarLojas(PARCEIRO);
  expect(loja).toEqual({ id: loja!.id, nome: "Centro", cidade: "São Paulo" });
  const hash = async () => (await dono.query("SELECT codigo_hash FROM loja WHERE id = $1", [loja!.id])).rows[0].codigo_hash;
  expect(await hash()).toBe(protegerCodigo(resposta.codigo.toLowerCase().replace("-", " ")));
  await expect(comContexto(PARCEIRO, (banco) => banco.query("SELECT codigo_hash FROM loja"))).rejects.toMatchObject({ code: "42501" });

  const novo = await trocarCodigo(PARCEIRO, loja!.id);
  expect(novo).not.toBe(resposta.codigo);
  expect(await hash()).toBe(protegerCodigo(novo!));
  const ator = `parceiro:${PARCEIRO.usuarioId}`;
  expect(await acoes()).toEqual([{ ator, acao: "loja.cadastrada" }, { ator, acao: "loja.codigo_trocado" }]);
});

it("recusa loja sem cidade ou repetida, mesmo com dois cliques", async () => {
  expect(await cadastrarLoja(PARCEIRO, { nome: "Centro", cidade: "" })).toEqual({ ok: false, erros: { cidade: "invalido" } });
  const loja = { nome: "Centro", cidade: "Santos" };
  const respostas = await Promise.all([cadastrarLoja(PARCEIRO, loja), cadastrarLoja(PARCEIRO, loja)]);
  expect(respostas).toContainEqual({ ok: false, erros: { nome: "repetido" } });
  expect(await listarLojas(PARCEIRO)).toHaveLength(1);
});

it("o Parceiro não troca o código da loja de outra marca nem cria loja nela", async () => {
  expect(await trocarCodigo(PARCEIRO, LOJA_ALHEIA)).toBeNull();
  expect((await dono.query("SELECT codigo_hash FROM loja WHERE id = $1", [LOJA_ALHEIA])).rows).toEqual([{ codigo_hash: "alheio" }]);
  const criar = comContexto(PARCEIRO, (banco) =>
    banco.query("INSERT INTO loja (marca_id, nome, cidade, codigo_hash) VALUES ($1, 'x', 'y', 'z')", [OUTRA_MARCA]),
  );
  await expect(criar).rejects.toMatchObject({ code: "42501" });
});

it("inativar a marca esconde as ofertas e corta o Parceiro na hora; reativar devolve", async () => {
  const ofertas = async () =>
    (await comContexto(PESSOA_AURORA, (banco) => banco.query("SELECT count(*)::int AS n FROM oferta"))).rows[0].n;
  expect(await ofertas()).toBe(1);

  expect(await mudarSituacao(ADMIN, MARCA, false)).toBe(true);
  expect(await mudarSituacao(ADMIN, MARCA, false)).toBe(false);
  expect(await ofertas()).toBe(0);
  expect(await buscarContexto(entrada, PARCEIRO.usuarioId)).toBeNull();
  expect(await reenviarConvite(ADMIN, MARCA)).toBe(false);

  expect(await mudarSituacao(ADMIN, MARCA, true)).toBe(true);
  expect(await ofertas()).toBe(1);
  expect(await buscarContexto(entrada, PARCEIRO.usuarioId)).toEqual(PARCEIRO);
  expect(await reenviarConvite(ADMIN, MARCA)).toBe(true);
  expect((await acoes()).map(({ acao }) => acao)).toEqual(["marca.inativada", "marca.reativada"]);
});

it.each([RH_AURORA, PESSOA_AURORA])("o banco impede $papel de cadastrar marca ou loja", async (contexto) => {
  const dados = { nome: "Nova", cnpj: "11222333000181", emailDoParceiro: "novo@nova.example" };
  await expect(cadastrarMarca(contexto as unknown as ContextoAdmin, dados)).rejects.toMatchObject({ code: "42501" });
  const loja = cadastrarLoja(contexto as unknown as ContextoParceiro, { nome: "Centro", cidade: "Santos" });
  await expect(loja).rejects.toMatchObject({ code: "42501" });
});
