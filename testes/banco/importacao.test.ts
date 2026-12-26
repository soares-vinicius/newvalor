import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import type { ContextoRh } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { cadastrarColaborador, conferirPlanilha, importarPlanilha } from "../../src/colaboradores/importar";
import { cpfDeTeste } from "../apoio/cpf";
import { apagarDados, AURORA, BRISA, criarDados, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const RH: ContextoRh = { papel: "rh", usuarioId: AURORA.rh, empresaId: AURORA.empresa };
const RH_BRISA: ContextoRh = { papel: "rh", usuarioId: BRISA.rh, empresaId: BRISA.empresa };

type Pessoa = [email: string, sequencia: number];
const planilha = (...pessoas: Pessoa[]) =>
  new TextEncoder().encode(["email;cpf", ...pessoas.map(([email, n]) => `${email};${cpfDeTeste(n)}`)].join("\n"));
const ANA: Pessoa = ["ana@aurora.example", 1001];
const BIA: Pessoa = ["bia@aurora.example", 1002];

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.SITE_URL = "http://localhost:3000";
  process.env.CPF_SEGREDO = "segredo-usado-somente-nos-testes-1111";
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("DELETE FROM registro_auditoria");
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

const pessoas = async (empresa = AURORA.empresa) =>
  (
    await dono.query(
      `SELECT c.email, u.email AS acesso, u.papel, c.situacao FROM colaborador c LEFT JOIN usuario u ON u.id = c.usuario_id
        WHERE c.empresa_id = $1 AND c.email NOT LIKE 'pessoa@%' ORDER BY c.email`,
      [empresa],
    )
  ).rows;
const contagem = (novas: number, atualizadas: number, semMudanca: number) => ({
  ok: true,
  resumo: { novas, atualizadas, semMudanca, comErro: [], colunasIgnoradas: 0 },
});

it("a prévia não grava nada; a confirmação cria a pessoa e o acesso", async () => {
  expect(await conferirPlanilha(RH, planilha(ANA, BIA))).toEqual(contagem(2, 0, 0));
  expect(await pessoas()).toEqual([]);

  expect(await importarPlanilha(RH, planilha(ANA, BIA))).toEqual(contagem(2, 0, 0));
  expect(await pessoas()).toEqual(
    [ANA, BIA].map(([email]) => ({ email, acesso: email, papel: "colaborador", situacao: "convidado" })),
  );
  const { rows } = await dono.query("SELECT ator, acao, quantidade FROM registro_auditoria");
  expect(rows).toEqual([{ ator: `rh:${AURORA.rh}`, acao: "colaborador.importacao", quantidade: 2 }]);
});

it("reenviar o arquivo não duplica ninguém, nem com envios simultâneos", async () => {
  const respostas = await Promise.all([1, 2, 3].map(() => importarPlanilha(RH, planilha(ANA, BIA))));
  expect(respostas).toContainEqual(contagem(2, 0, 0));
  expect(respostas.filter((resposta) => resposta.ok && resposta.resumo.semMudanca === 2)).toHaveLength(2);
  expect(await importarPlanilha(RH, planilha(BIA, ANA))).toEqual(contagem(0, 0, 2));
  expect(await pessoas()).toHaveLength(2);
});

it.each(["convidado", "ativo"])("o RH não troca o e-mail de quem já tem acesso (%s): entraria na conta da pessoa", async (situacao) => {
  await importarPlanilha(RH, planilha(ANA, BIA));
  if (situacao === "ativo") {
    await dono.query("UPDATE colaborador SET situacao = 'ativo', termos_aceitos_em = now(), termos_versao = 'x' WHERE email = $1", [ANA[0]]);
  }
  await dono.query(
    "INSERT INTO sessao (usuario_id, token, expira_em) SELECT id, email, now() + interval '1 day' FROM usuario WHERE email = ANY($1)",
    [[ANA[0], BIA[0]]],
  );
  const nova: Pessoa = ["do.rh@aurora.example", ANA[1]];
  const recusa = { linha: 2, motivo: "Esta pessoa já está na lista com outro e-mail, que não pode ser trocado por aqui." };
  expect(await conferirPlanilha(RH, planilha(nova, BIA))).toMatchObject({ resumo: { comErro: [recusa] } });
  expect(await importarPlanilha(RH, planilha(nova, BIA))).toMatchObject({
    resumo: { novas: 0, atualizadas: 0, semMudanca: 1, comErro: [recusa] },
  });
  expect(await cadastrarColaborador(RH, { email: nova[0], cpf: cpfDeTeste(nova[1]) })).toEqual({
    ok: false,
    erros: { email: recusa.motivo },
  });
  expect((await pessoas()).map(({ email, acesso }) => [email, acesso])).toEqual([[ANA[0], ANA[0]], [BIA[0], BIA[0]]]);
  expect((await dono.query("SELECT 1 FROM usuario WHERE email = $1", [nova[0]])).rowCount).toBe(0);
  expect((await dono.query("SELECT 1 FROM sessao")).rowCount).toBe(2);
  await dono.query("DELETE FROM sessao");
});

it("linha com erro não impede as outras", async () => {
  const arquivo = new TextEncoder().encode(
    `email;cpf\nana@aurora.example;${cpfDeTeste(1001)}\nbia;${cpfDeTeste(1002)}\nrh@aurora.example;${cpfDeTeste(1003)}`,
  );
  const esperado = {
    resumo: {
      novas: 1,
      comErro: [
        { linha: 3, motivo: "E-mail inválido." },
        { linha: 4, motivo: "Este e-mail não pode ser usado. Peça outro à pessoa." },
      ],
    },
  };
  expect(await conferirPlanilha(RH, arquivo)).toMatchObject(esperado);
  expect(await importarPlanilha(RH, arquivo)).toMatchObject(esperado);
  expect(await pessoas()).toHaveLength(1);
});

it("pessoa desligada não volta a ter acesso pela planilha", async () => {
  await importarPlanilha(RH, planilha(ANA));
  await dono.query("UPDATE colaborador SET situacao = 'desligado' WHERE email = $1", [ANA[0]]);
  expect(await importarPlanilha(RH, planilha(["ana.nova@aurora.example", ANA[1]]))).toMatchObject({
    resumo: { novas: 0, atualizadas: 0, comErro: [{ linha: 2, motivo: expect.stringContaining("desligada") }] },
  });
  expect(await pessoas()).toMatchObject([{ email: ANA[0], situacao: "desligado" }]);
});

it("quem não está na planilha continua com acesso", async () => {
  await importarPlanilha(RH, planilha(ANA, BIA));
  await importarPlanilha(RH, planilha(ANA));
  expect((await pessoas()).map(({ situacao }) => situacao)).toEqual(["convidado", "convidado"]);
});

it("uma empresa não altera nem descobre pessoas de outra", async () => {
  await importarPlanilha(RH_BRISA, planilha(["caio@brisa.example", 1001]));
  // Mesmo CPF em outra empresa é outra pessoa cadastrada, com outra chave no banco.
  expect(await importarPlanilha(RH, planilha(ANA))).toEqual(contagem(1, 0, 0));
  const { rows } = await dono.query("SELECT count(DISTINCT cpf_hmac)::int AS chaves FROM colaborador WHERE email = ANY($1)", [
    [ANA[0], "caio@brisa.example"],
  ]);
  expect(rows).toEqual([{ chaves: 2 }]);
  // E-mail em uso na Brisa e na própria Aurora recebem o mesmo motivo.
  const motivo = async (email: string) => {
    const resposta = await conferirPlanilha(RH, planilha([email, 1009]));
    return resposta.ok && resposta.resumo.comErro[0]?.motivo;
  };
  expect(await motivo("caio@brisa.example")).toBe(await motivo("rh@aurora.example"));
  expect(await pessoas(BRISA.empresa)).toMatchObject([{ email: "caio@brisa.example" }]);
});

it("só o RH importa", async () => {
  const tentativa = importarPlanilha(PESSOA_AURORA as unknown as ContextoRh, planilha(ANA));
  await expect(tentativa).rejects.toMatchObject({ code: "42501" });
  expect(await pessoas()).toEqual([]);
});

it("o banco não guarda o CPF em nenhuma tabela", async () => {
  await importarPlanilha(RH, planilha(ANA));
  const { rows } = await comContexto(RH_AURORA, (banco) => banco.query("SELECT c::text AS tudo FROM colaborador c"));
  const hexadecimal = Buffer.from(cpfDeTeste(ANA[1])).toString("hex");
  for (const { tudo } of rows) {
    expect(tudo).not.toContain(cpfDeTeste(ANA[1]));
    expect(tudo).not.toContain(hexadecimal);
  }
});

it("5.000 linhas são conferidas e gravadas em poucos segundos", async () => {
  const muitas = planilha(...Array.from({ length: 5000 }, (_, i): Pessoa => [`p${i}@aurora.example`, 50_000 + i]));
  const inicio = performance.now();
  expect(await conferirPlanilha(RH, muitas)).toEqual(contagem(5000, 0, 0));
  expect(await importarPlanilha(RH, muitas)).toEqual(contagem(5000, 0, 0));
  expect(await importarPlanilha(RH, muitas)).toEqual(contagem(0, 0, 5000));
  const tempo = performance.now() - inicio;
  console.info(`5.000 linhas, conferir + gravar + reenviar: ${Math.round(tempo)} ms`);
  expect(tempo).toBeLessThan(10_000);
}, 20_000);

it("cadastrar uma pessoa segue as regras da planilha e não duplica ninguém", async () => {
  const [email, sequencia] = ANA;
  const cpf = cpfDeTeste(sequencia);
  const cadastrar = (dados: { email: string; cpf: string }) => cadastrarColaborador(RH, dados);
  const respostas = await Promise.all([1, 2].map(() => cadastrar({ email: ` ${email.toUpperCase()} `, cpf })));
  expect(respostas).toEqual(expect.arrayContaining([{ ok: true, situacao: "nova" }, { ok: true, situacao: "igual" }]));
  expect(await importarPlanilha(RH, planilha(ANA))).toEqual(contagem(0, 0, 1));
  expect(await pessoas()).toMatchObject([{ email, acesso: email }]);
});

it("cadastrar uma pessoa explica a recusa no campo certo, sem repetir o CPF", async () => {
  const cpf = cpfDeTeste(ANA[1]);
  const recusas = [
    await cadastrarColaborador(RH, { email: "x", cpf: "123" }),
    await cadastrarColaborador(RH, { email: "pessoa@brisa.example", cpf }),
  ];
  expect(recusas).toEqual([
    { ok: false, erros: { email: expect.stringContaining("Confira"), cpf: expect.stringContaining("não é válido") } },
    { ok: false, erros: { email: expect.stringContaining("não pode ser usado") } },
  ]);
  await cadastrarColaborador(RH, { email: ANA[0], cpf });
  await dono.query("UPDATE colaborador SET situacao = 'desligado' WHERE email = $1", [ANA[0]]);
  const desligada = await cadastrarColaborador(RH, { email: ANA[0], cpf });
  expect(desligada).toEqual({ ok: false, erros: { cpf: expect.stringContaining("desligada") } });
  expect(JSON.stringify([...recusas, desligada])).not.toContain(cpf);
});
