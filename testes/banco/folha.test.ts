import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it, vi } from "vitest";
import type { ContextoRh } from "../../src/acesso/contexto";
import { POST } from "../../src/app/api/folha/route";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { protegerCpf } from "../../src/colaboradores/cpf";
import { cadastrarColaborador } from "../../src/colaboradores/importar";
import { encerrarEntrada } from "../../src/entrada/autenticacao";
import { buscarLigacao, criarChave, desligarLigacao, reconhecerFolha } from "../../src/folha/ligacao";
import { cpfDeTeste } from "../apoio/cpf";
import { apagarDados, AURORA, BRISA, criarDados } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const RH: ContextoRh = { papel: "rh", usuarioId: AURORA.rh, empresaId: AURORA.empresa };
const RH_BRISA: ContextoRh = { papel: "rh", usuarioId: BRISA.rh, empresaId: BRISA.empresa };
const [ANA, BIA, CAIO, DAVI] = [8001, 8002, 8003, 8004].map(cpfDeTeste) as [string, string, string, string];
let pasta: string;
let chave: string;

beforeAll(async () => {
  pasta = await mkdtemp(path.join(tmpdir(), "folha-"));
  Object.assign(process.env, {
    BANCO_URL_APP: inject("urlApp"),
    BANCO_URL_ENTRADA: inject("urlEntrada"),
    SITE_URL: "http://localhost:3000",
    ENTRADA_SEGREDO: "segredo-usado-somente-nos-testes-0000",
    CPF_SEGREDO: "segredo-usado-somente-nos-testes-1111",
    EMAIL_PASTA_LOCAL: pasta,
  });
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  chave = await criarChave(RH);
  await dono.query("DELETE FROM registro_auditoria");
});
afterAll(async () => {
  await encerrarEntrada();
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
  await rm(pasta, { recursive: true });
});

async function enviar(linhas: string[], { com = chave, conferir = false, cabecalho = "email;cpf;situacao" } = {}) {
  const resposta = await POST(
    new Request(`http://localhost:3000/api/folha${conferir ? "?conferir=1" : ""}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${com}` },
      body: [cabecalho, ...linhas].join("\n"),
    }),
  );
  return { situacao: resposta.status, corpo: await resposta.json() };
}
const situacaoDe = async (cpf: string, empresa = AURORA.empresa) =>
  (await dono.query("SELECT situacao FROM colaborador WHERE empresa_id = $1 AND cpf_hmac = $2", [empresa, protegerCpf(cpf, empresa)])).rows[0]?.situacao;
const registros = async () =>
  (await dono.query("SELECT ator, acao, quantidade FROM registro_auditoria ORDER BY id")).rows.map(({ ator, acao, quantidade }) => [ator.split(":")[0], acao, quantidade]);

it("a folha cadastra e desliga pessoas da própria empresa, e o RH vê o último envio", async () => {
  await cadastrarColaborador(RH_BRISA, { email: "ana@brisa.example", cpf: ANA });
  await dono.query("DELETE FROM registro_auditoria");
  expect(await buscarLigacao(RH)).toMatchObject({ ultimo: null });
  expect(await enviar([`ana@aurora.example;${ANA};ativo`, `;${BIA};`])).toEqual({
    situacao: 200,
    corpo: { gravado: true, novas: 2, atualizadas: 0, aConfirmar: 0, desligadas: 0, semMudanca: 0, comErro: [] },
  });
  expect((await enviar([`ana@aurora.example;${ANA};Desligado`, `;${BIA};ativo`])).corpo).toMatchObject({ desligadas: 1, semMudanca: 1 });
  expect(await situacaoDe(ANA)).toBe("desligado");
  expect(await situacaoDe(ANA, BRISA.empresa)).toBe("convidado");
  expect((await buscarLigacao(RH))!.ultimo).toMatchObject({ novas: 0, desligadas: 1, comErro: 0 });
  expect((await buscarLigacao(RH_BRISA))!.ultimo).toBeNull();
  expect(await registros()).toEqual([
    ["folha", "colaborador.importacao", 2],
    ["folha", "colaborador.desligado", null],
    ["folha", "colaborador.importacao", 0],
  ]);
});

it("quem sai perde a sessão na hora, e quem não está no arquivo continua", async () => {
  await enviar([`ana@aurora.example;${ANA};ativo`, `;${BIA};ativo`]);
  await dono.query("INSERT INTO sessao (usuario_id, token, expira_em) SELECT id, 't', now() + interval '1 day' FROM usuario WHERE email = 'ana@aurora.example'");
  await enviar([`;${ANA};desligado`]);
  expect((await dono.query("SELECT 1 FROM sessao")).rowCount).toBe(0);
  expect(await situacaoDe(BIA)).toBe("convidado");
});

it("recontratado, afastado ou com linha errada não é desligado por engano", async () => {
  await enviar([ANA, BIA, CAIO, DAVI].map((cpf) => `;${cpf};ativo`));
  const { corpo } = await enviar([
    `;${ANA};desligado`,
    `;${ANA};ativo`,
    `;${BIA};desligado`,
    `sem-arroba;${BIA};ativo`,
    `;${CAIO};férias`,
    `;${CAIO};desligado`,
    `;${DAVI};desligado`,
    `;${DAVI};desligado`,
    ";123;desligado",
  ]);
  expect(corpo).toMatchObject({
    desligadas: 1,
    comErro: [
      { linha: 5, motivo: "E-mail inválido." },
      { linha: 6, motivo: "A situação precisa ser “ativo” ou “desligado”." },
      { linha: 10, motivo: "CPF inválido." },
    ],
  });
  expect(await Promise.all([ANA, BIA, CAIO, DAVI].map((cpf) => situacaoDe(cpf)))).toEqual(["convidado", "convidado", "convidado", "desligado"]);
});

it("quem o RH já desligou não volta pela folha", async () => {
  await enviar([`;${ANA};ativo`]);
  await enviar([`;${ANA};desligado`]);
  expect((await enviar([`;${ANA};ativo`])).corpo.comErro).toEqual([{ linha: 2, motivo: expect.stringContaining("reative o acesso na ficha") }]);
  expect(await situacaoDe(ANA)).toBe("desligado");
});

it("a folha não vê nem desliga o familiar de um funcionário", async () => {
  await dono.query(
    "INSERT INTO colaborador (empresa_id, titular_id, email, cpf_hmac) VALUES ($1, $2, 'familiar@pessoal.example', $3)",
    [AURORA.empresa, AURORA.colaborador, protegerCpf(ANA, AURORA.empresa)],
  );
  const folha = (await reconhecerFolha(`Bearer ${chave}`))!;
  const { rows } = await comContexto(folha, (banco) => banco.query("SELECT 1 FROM colaborador WHERE email = 'familiar@pessoal.example'"));
  expect(rows).toEqual([]);
  expect((await enviar([`;${ANA};desligado`])).corpo).toMatchObject({ desligadas: 0 });
  // Quem chega como funcionário ganha a própria linha, e a resposta não conta que já havia outra.
  expect((await enviar([`;${ANA};ativo`])).corpo).toMatchObject({ novas: 1, comErro: [] });
  expect((await enviar([`;${ANA};desligado`])).corpo).toMatchObject({ desligadas: 1 });
  const linhas = await dono.query("SELECT situacao FROM colaborador WHERE cpf_hmac = $1 ORDER BY titular_id NULLS LAST", [protegerCpf(ANA, AURORA.empresa)]);
  expect(linhas.rows.map(({ situacao }) => situacao)).toEqual(["convidado", "desligado"]);
});

it("só conferir não grava nada", async () => {
  await enviar([`;${ANA};ativo`]);
  await dono.query("DELETE FROM registro_auditoria");
  const antes = await buscarLigacao(RH);
  expect((await enviar([`;${ANA};desligado`, `;${BIA};ativo`], { conferir: true })).corpo).toMatchObject({ gravado: false, novas: 1, desligadas: 1 });
  expect([await situacaoDe(ANA), await situacaoDe(BIA)]).toEqual(["convidado", undefined]);
  expect(await buscarLigacao(RH)).toEqual(antes);
  expect(await registros()).toEqual([]);
});

it("trocar o e-mail de quem já tem acesso continua pedindo a confirmação da pessoa", async () => {
  await enviar([`ana@aurora.example;${ANA};ativo`]);
  expect((await enviar([`outra@aurora.example;${ANA};ativo`])).corpo).toMatchObject({ aConfirmar: 1 });
  expect((await dono.query("SELECT 1 FROM usuario WHERE email = 'outra@aurora.example'")).rowCount).toBe(0);
  const caixa = await readFile(path.join(pasta, "caixa.jsonl"), "utf8");
  expect(caixa.trim().split("\n").map((linha) => JSON.parse(linha).para)).toContain("ana@aurora.example");
});

it("chave errada, trocada, desligada ou de empresa suspensa não entra", async () => {
  const recusada = { situacao: 401, corpo: { erro: "A chave não vale. Peça a atual ao RH." } };
  const linhas = [`;${ANA};ativo`];
  for (const com of ["", "folha_x", `folha_${"A".repeat(43)}`]) expect(await enviar(linhas, { com })).toEqual(recusada);
  await dono.query("UPDATE empresa SET situacao = 'suspensa' WHERE id = $1", [AURORA.empresa]);
  expect(await enviar(linhas)).toEqual(recusada);
  await dono.query("UPDATE empresa SET situacao = 'ativa' WHERE id = $1", [AURORA.empresa]);
  const nova = await criarChave(RH);
  expect(await enviar(linhas)).toEqual(recusada);
  expect((await enviar(linhas, { com: nova })).situacao).toBe(200);
  expect(await desligarLigacao(RH)).toBe(true);
  expect(await desligarLigacao(RH)).toBe(false);
  expect(await enviar(linhas, { com: nova })).toEqual(recusada);
  expect(await buscarLigacao(RH)).toBeNull();
  expect((await buscarLigacao(RH_BRISA))).not.toBeNull();
});

it("duas trocas de chave ao mesmo tempo deixam uma só valendo", async () => {
  const chaves = await Promise.all([criarChave(RH), criarChave(RH)]);
  const donas = await Promise.all(chaves.map((uma) => reconhecerFolha(`Bearer ${uma}`)));
  expect(donas.filter(Boolean)).toHaveLength(1);
});

it("explica o arquivo errado, sem repetir o conteúdo, e recusa o grande demais", async () => {
  expect(await enviar(["x"], { cabecalho: "nome" })).toMatchObject({ situacao: 422, corpo: { erro: expect.stringContaining("primeira linha") } });
  expect((await enviar([])).situacao).toBe(422);
  expect((await enviar(["x".repeat(901 * 1024)])).situacao).toBe(413);
  const espiao = vi.spyOn(console, "error");
  const { corpo } = await enviar([`sem-arroba;${ANA};ativo`, `;${BIA};${BIA}`]);
  expect(JSON.stringify(corpo)).not.toMatch(/\d{8,}|sem-arroba/);
  expect(espiao).not.toHaveBeenCalled();
});

it("a folha não lê cupom, relatório, perfil nem convite, e o funcionário não vê a ligação", async () => {
  const folha = (await reconhecerFolha(`Bearer ${chave}`))!;
  for (const tabela of ["cupom", "relatorio_mensal", "adesao_mensal", "divulgacao", "usuario", "favorito_marca", "pedido_de_loja"]) {
    expect((await comContexto(folha, (banco) => banco.query(`SELECT count(*)::int AS n FROM ${tabela}`))).rows, tabela).toEqual([{ n: 0 }]);
  }
  expect((await comContexto(folha, (banco) => banco.query("SELECT * FROM perfis_da_empresa('x')"))).rows).toEqual([]);
  await expect(comContexto(RH, (banco) => banco.query("SELECT chave FROM ligacao_da_folha"))).rejects.toMatchObject({ code: "42501" });
  const pessoa = { papel: "colaborador", usuarioId: AURORA.colaborador, empresaId: AURORA.empresa, colaboradorId: AURORA.colaborador, termosAceitos: true } as const;
  expect((await comContexto(pessoa, (banco) => banco.query("SELECT id FROM ligacao_da_folha"))).rows).toEqual([]);
});
