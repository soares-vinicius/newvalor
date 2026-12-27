import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import type { ContextoRh } from "../../src/acesso/contexto";
import { encerrarBanco } from "../../src/banco/conexao";
import { desligarColaborador, reativarColaborador } from "../../src/colaboradores/desligar";
import { listarColaboradores, PESSOAS_POR_LISTA, type Situacao } from "../../src/colaboradores/listar";
import { apagarDados, AURORA, BRISA, criarDados } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const RH: ContextoRh = { papel: "rh", usuarioId: AURORA.rh, empresaId: AURORA.empresa };

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query(
    "INSERT INTO sessao (usuario_id, token, expira_em) VALUES ($1, 'aurora', now() + interval '1 day'), ($2, 'brisa', now() + interval '1 day')",
    [AURORA.colaborador, BRISA.colaborador],
  );
  await dono.query("DELETE FROM registro_auditoria");
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

const estado = async () => ({
  cupons: (await dono.query("SELECT codigo, situacao FROM cupom ORDER BY codigo")).rows.map((c) => [c.codigo, c.situacao]),
  sessoes: (await dono.query("SELECT token FROM sessao ORDER BY token")).rows.map((s) => s.token),
  registros: (await dono.query("SELECT ator, alvo_id FROM registro_auditoria WHERE acao = 'colaborador.desligado'")).rows,
});

it("desligar cancela o cupom em aberto, apaga a sessão e registra uma só vez, sem tocar na outra empresa", async () => {
  const respostas = await Promise.all([1, 2, 3].map(() => desligarColaborador(RH, AURORA.colaborador)));
  expect(respostas.filter(Boolean)).toHaveLength(1);
  expect(await estado()).toEqual({
    cupons: [["TESTEAurora", "cancelado"], ["TESTEBrisa", "gerado"]],
    sessoes: ["brisa"],
    registros: [{ ator: `rh:${AURORA.rh}`, alvo_id: AURORA.colaborador }],
  });
});

it("cupom já usado continua usado", async () => {
  await dono.query("INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) SELECT id, id, 'Loja', 'São Paulo', 'x' FROM marca");
  await dono.query("INSERT INTO oferta_loja SELECT o.id, l.id, l.marca_id FROM oferta o, loja l");
  await dono.query(
    "UPDATE cupom SET situacao = 'usado', usado_em = now(), loja_id = (SELECT id FROM loja), economia_centavos = 100 WHERE codigo = 'TESTEAurora'",
  );
  expect(await desligarColaborador(RH, AURORA.colaborador)).toBe(true);
  expect((await estado()).cupons).toContainEqual(["TESTEAurora", "usado"]);
});

it.each([
  ["de outra empresa", BRISA.colaborador],
  ["inexistente", "ffffffff-0000-4000-8000-000000000001"],
  ["malformado", "' OR true --"],
])("id %s não muda nada", async (_, id) => {
  const antes = await estado();
  expect(await desligarColaborador(RH, id)).toBe(false);
  expect(await estado()).toEqual(antes);
});

it("quem volta recupera o acesso com o mesmo histórico, sem os cupons cancelados, e aceita os termos de novo", async () => {
  expect(await reativarColaborador(RH, AURORA.colaborador)).toBe(false);
  await desligarColaborador(RH, AURORA.colaborador);
  await dono.query("DELETE FROM registro_auditoria");
  const respostas = await Promise.all([1, 2, 3].map(() => reativarColaborador(RH, AURORA.colaborador)));
  expect(respostas.filter(Boolean)).toHaveLength(1);
  const { rows } = await dono.query("SELECT colaborador_id, termos_versao FROM contexto_do_usuario($1)", [AURORA.colaborador]);
  expect(rows).toEqual([{ colaborador_id: AURORA.colaborador, termos_versao: null }]);
  expect((await estado()).cupons).toContainEqual(["TESTEAurora", "cancelado"]);
  expect((await dono.query("SELECT ator, acao, alvo_id FROM registro_auditoria")).rows).toEqual([
    { ator: `rh:${AURORA.rh}`, acao: "colaborador.reativado", alvo_id: AURORA.colaborador },
  ]);
});

it.each([
  ["de outra empresa", BRISA.colaborador],
  ["malformado", "' OR true --"],
])("não reativa id %s", async (_, id) => {
  await dono.query("UPDATE colaborador SET situacao = 'desligado'");
  expect(await reativarColaborador(RH, id)).toBe(false);
  expect((await dono.query("SELECT 1 FROM colaborador WHERE situacao <> 'desligado'")).rowCount).toBe(0);
});

it("a lista traz só a própria empresa, busca por parte do e-mail e não revela quem ativou a conta", async () => {
  expect(await listarColaboradores(RH)).toEqual({
    filtro: { busca: "", situacao: "todas", pagina: 1 },
    total: 1,
    paginas: 1,
    pessoas: [{ id: AURORA.colaborador, email: "pessoa@aurora.example", nome: "", desligada: false, emailAConfirmar: true, perfilAConferir: false }],
  });
  expect((await listarColaboradores(RH, { busca: " PESSOA@ " })).total).toBe(1);
  expect((await listarColaboradores(RH, { busca: "pessoa@\0" })).total).toBe(1);
  for (const busca of ["brisa", "%", "_"]) expect((await listarColaboradores(RH, { busca })).total).toBe(0);
});

it("a lista grande mostra todas as pessoas, em páginas, com os desligados no fim", async () => {
  await dono.query(
    `INSERT INTO colaborador (empresa_id, email, cpf_hmac)
     SELECT $1, 'p' || lpad(n::text, 3, '0') || '@aurora.example', int4send(n) FROM generate_series(1, 60) n`,
    [AURORA.empresa],
  );
  await dono.query("UPDATE colaborador SET situacao = 'desligado' WHERE email = 'p001@aurora.example'");
  const primeira = await listarColaboradores(RH);
  expect(primeira).toMatchObject({ total: 61, paginas: 2 });
  expect(primeira.pessoas).toHaveLength(PESSOAS_POR_LISTA);
  const segunda = await listarColaboradores(RH, { pagina: 2 });
  expect(segunda.pessoas).toHaveLength(11);
  expect(segunda.pessoas.at(-1)).toMatchObject({ email: "p001@aurora.example", desligada: true });
  expect(new Set([...primeira.pessoas, ...segunda.pessoas].map(({ id }) => id)).size).toBe(61);
  expect((await listarColaboradores(RH, { pagina: 99 })).filtro.pagina).toBe(2);
  expect((await listarColaboradores(RH, { pagina: -1 })).filtro.pagina).toBe(1);
});

it("o filtro separa quem tem acesso, quem foi desligado e quem tem e-mail a confirmar", async () => {
  await dono.query(
    `INSERT INTO colaborador (empresa_id, email, cpf_hmac, situacao)
     VALUES ($1, 'fora@aurora.example', '\\x02', 'desligado'), ($1, 'dentro@aurora.example', '\\x03', 'convidado')`,
    [AURORA.empresa],
  );
  const emails = async (situacao: Situacao) => (await listarColaboradores(RH, { situacao })).pessoas.map(({ email }) => email);
  expect(await emails("com_acesso")).toEqual(["dentro@aurora.example", "pessoa@aurora.example"]);
  expect(await emails("desligadas")).toEqual(["fora@aurora.example"]);
  expect(await emails("email_a_confirmar")).toEqual(["pessoa@aurora.example"]);
  expect(await emails("toString" as Situacao)).toHaveLength(3);
});
