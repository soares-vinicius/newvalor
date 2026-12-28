import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it, vi } from "vitest";
import type { ContextoColaborador, ContextoRh } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { cadastrarColaborador, conferirPlanilha, importarPlanilha } from "../../src/colaboradores/importar";
import { buscarTroca, responderTroca } from "../../src/colaboradores/troca-de-email";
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
  process.env.EMAIL_PASTA_LOCAL = await mkdtemp(path.join(tmpdir(), "vantae-troca-"));
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("DELETE FROM registro_auditoria");
  await rm(caixa(), { force: true });
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
  await rm(process.env.EMAIL_PASTA_LOCAL!, { recursive: true, force: true });
});

const caixa = () => path.join(process.env.EMAIL_PASTA_LOCAL!, "caixa.jsonl");
const mensagens = async () =>
  (await readFile(caixa(), "utf8").catch(() => "")).split("\n").filter(Boolean).map((linha) => JSON.parse(linha));
async function contextoDe(email: string): Promise<ContextoColaborador> {
  const { rows } = await dono.query("SELECT id, usuario_id FROM colaborador WHERE email = $1", [email]);
  const { id, usuario_id } = rows[0];
  return { papel: "colaborador", usuarioId: usuario_id, empresaId: AURORA.empresa, colaboradorId: id, termosAceitos: true };
}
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
  resumo: { novas, atualizadas, aConfirmar: 0, semEmail: 0, semMudanca, matriculas: 0, comErro: [], colunasIgnoradas: 0 },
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

it("anota cada aviso de troca assim que ele sai, antes de mandar o próximo", async () => {
  await importarPlanilha(RH, planilha(ANA, BIA));
  const anotados: number[] = [];
  vi.stubEnv("RESEND_CHAVE", "re_teste");
  vi.stubEnv("EMAIL_REMETENTE", "acesso@vantae.example");
  vi.stubGlobal("fetch", async () => {
    anotados.push((await dono.query("SELECT 1 FROM troca_de_email WHERE avisada_em IS NOT NULL AND email_novo NOT LIKE 'pessoa%'")).rowCount!);
    return new Response("{}");
  });
  try {
    await importarPlanilha(RH, planilha(["ana.nova@aurora.example", ANA[1]], ["bia.nova@aurora.example", BIA[1]]));
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
  expect(anotados).toEqual([0, 1]);
  expect((await dono.query("SELECT 1 FROM troca_de_email WHERE avisada_em IS NULL")).rowCount).toBe(0);
});

it("reenviar o arquivo não duplica ninguém, nem com envios simultâneos", async () => {
  const respostas = await Promise.all([1, 2, 3].map(() => importarPlanilha(RH, planilha(ANA, BIA))));
  expect(respostas).toContainEqual(contagem(2, 0, 0));
  expect(respostas.filter((resposta) => resposta.ok && resposta.resumo.semMudanca === 2)).toHaveLength(2);
  expect(await importarPlanilha(RH, planilha(BIA, ANA))).toEqual(contagem(0, 0, 2));
  expect(await pessoas()).toHaveLength(2);
});

it.each(["convidado", "ativo"])("o e-mail de quem já tem acesso (%s) só muda depois que a própria pessoa confirma", async (situacao) => {
  await importarPlanilha(RH, planilha(ANA, BIA));
  if (situacao === "ativo") {
    await dono.query("UPDATE colaborador SET situacao = 'ativo', termos_aceitos_em = now(), termos_versao = 'x' WHERE email = $1", [ANA[0]]);
  }
  await dono.query(
    "INSERT INTO sessao (usuario_id, token, expira_em) SELECT id, email, now() + interval '1 day' FROM usuario WHERE email = ANY($1)",
    [[ANA[0], BIA[0]]],
  );
  const nova: Pessoa = ["ana.nova@aurora.example", ANA[1]];
  const pedido = { ok: true, resumo: { novas: 0, atualizadas: 0, aConfirmar: 1, semEmail: 0, semMudanca: 1, matriculas: 0, comErro: [], colunasIgnoradas: 0 } };
  expect(await conferirPlanilha(RH, planilha(nova, BIA))).toEqual(pedido);
  expect(await mensagens()).toEqual([]);
  // Repetir o mesmo pedido, pela planilha ou pela tela, avisa a pessoa uma vez só, e no e-mail atual.
  expect(await importarPlanilha(RH, planilha(nova, BIA))).toEqual(pedido);
  expect(await cadastrarColaborador(RH, { email: nova[0], cpf: cpfDeTeste(nova[1]) })).toEqual({ ok: true, situacao: "a_confirmar" });
  expect(await mensagens()).toMatchObject([{ para: ANA[0], texto: expect.not.stringContaining(nova[0]) }]);

  // Nada mudou ainda: o e-mail novo não entra em conta nenhuma.
  expect((await pessoas()).map(({ email, acesso }) => [email, acesso])).toEqual([[ANA[0], ANA[0]], [BIA[0], BIA[0]]]);
  expect((await dono.query("SELECT 1 FROM usuario WHERE email = $1", [nova[0]])).rowCount).toBe(0);
  expect((await dono.query("SELECT 1 FROM sessao")).rowCount).toBe(2);

  const ana = await contextoDe(ANA[0]);
  expect(await buscarTroca(ana)).toEqual({ atual: ANA[0], novo: nova[0] });
  expect(await buscarTroca(await contextoDe(BIA[0]))).toBeNull();
  expect(await responderTroca(await contextoDe(BIA[0]), nova[0], true)).toBe("mudou");
  expect(await responderTroca(ana, "outro@aurora.example", true)).toBe("mudou");
  expect(await responderTroca(ana, nova[0], true)).toBe("trocado");
  expect(await responderTroca(ana, nova[0], true)).toBe("mudou");
  expect(await pessoas()).toMatchObject([{ email: nova[0], acesso: nova[0], situacao }, { email: BIA[0] }]);
  expect((await dono.query("SELECT token FROM sessao")).rows).toEqual([{ token: BIA[0] }]);
  await dono.query("DELETE FROM sessao");
  const { rows } = await dono.query(
    "SELECT split_part(ator, ':', 1) AS quem, acao, alvo_id FROM registro_auditoria WHERE alvo_id IS NOT NULL ORDER BY id",
  );
  expect(rows).toEqual([
    { quem: "rh", acao: "colaborador.troca_pedida", alvo_id: ana.colaboradorId },
    { quem: "colaborador", acao: "colaborador.email_trocado", alvo_id: ana.colaboradorId },
  ]);
});

it("recusar mantém o e-mail; o RH cancela voltando ao atual; o último pedido vale", async () => {
  await importarPlanilha(RH, planilha(ANA));
  const ana = await contextoDe(ANA[0]);
  const pedir = (email: string) => importarPlanilha(RH, planilha([email, ANA[1]]));
  await pedir("um@aurora.example");
  await pedir("dois@aurora.example");
  expect(await responderTroca(ana, "um@aurora.example", true)).toBe("mudou");
  expect(await responderTroca(ana, "dois@aurora.example", false)).toBe("recusado");
  expect(await buscarTroca(ana)).toBeNull();
  await pedir("tres@aurora.example");
  await importarPlanilha(RH, planilha(ANA));
  expect(await buscarTroca(ana)).toBeNull();
  expect((await pessoas()).map(({ acesso }) => acesso)).toEqual([ANA[0]]);
  // Trocar de pedido várias vezes não enche a caixa de entrada: uma mensagem por dia.
  expect(await mensagens()).toHaveLength(1);
  await dono.query("UPDATE colaborador SET troca_avisada_em = now() - interval '25 hours'");
  await pedir("quatro@aurora.example");
  expect(await mensagens()).toHaveLength(2);
});

it("e-mail ocupado antes da confirmação não é tomado, e desligar apaga o pedido", async () => {
  await importarPlanilha(RH, planilha(ANA));
  const ana = await contextoDe(ANA[0]);
  await importarPlanilha(RH, planilha(["disputado@aurora.example", ANA[1]]));
  await importarPlanilha(RH_BRISA, planilha(["disputado@aurora.example", 1050]));
  expect(await responderTroca(ana, "disputado@aurora.example", true)).toBe("email_em_uso");
  expect((await pessoas()).map(({ acesso }) => acesso)).toEqual([ANA[0]]);
  await importarPlanilha(RH, planilha(["livre@aurora.example", ANA[1]]));
  await dono.query("UPDATE colaborador SET situacao = 'desligado' WHERE id = $1", [ana.colaboradorId]);
  expect(await responderTroca(ana, "livre@aurora.example", true)).toBe("mudou");
  expect((await dono.query("SELECT 1 FROM troca_de_email WHERE colaborador_id = $1", [ana.colaboradorId])).rowCount).toBe(0);
});

it("o RH não confirma no lugar da pessoa", async () => {
  const tentativa = responderTroca(RH as unknown as ContextoColaborador, "pessoa.nova@aurora.example", true);
  await expect(tentativa).rejects.toMatchObject({ code: "42501" });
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
    await cadastrarColaborador(RH, { email: "x", cpf: "12a" }),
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
