import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, expect, inject, it, vi } from "vitest";
import type { ContextoColaborador, ContextoRh } from "../../src/acesso/contexto";
import { obterSessao } from "../../src/acesso/sessao";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { desligarColaborador, reativarColaborador, refazerEntradaPorConvite } from "../../src/colaboradores/desligar";
import { buscarFicha } from "../../src/colaboradores/ficha";
import { cadastrarColaborador } from "../../src/colaboradores/importar";
import { listarColaboradores } from "../../src/colaboradores/listar";
import { gerarCupom } from "../../src/cupons/cupons";
import { buscarMinhaEmpresa } from "../../src/empresas/minha-empresa";
import { encerrarEntrada } from "../../src/entrada/autenticacao";
import { buscarConviteDeFamiliar, entrarComoFamiliar, pedirComoFamiliar } from "../../src/entrada/familiar";
import { convidarFamiliar, FAMILIARES_POR_PESSOA, listarFamiliares, removerFamiliar, sairDoClube } from "../../src/familiares/familiares";
import { salvarPerfil } from "../../src/perfil/perfil";
import { aceitarTermos } from "../../src/termos/aceite";
import { VERSAO_DOS_TERMOS } from "../../src/termos/texto";
import { cpfDeTeste } from "../apoio/cpf";
import { apagarDados, AURORA, BRISA, criarDados, MARCA, OFERTA, PESSOA_AURORA, RH_AURORA } from "./dados";

const depois = vi.hoisted(() => ({ tarefas: [] as Promise<unknown>[] }));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (tarefa: () => Promise<unknown>) => void depois.tarefas.push(tarefa()),
}));

const dono = new pg.Client({ connectionString: inject("urlDono") });
const admin = new pg.Client({ connectionString: inject("urlAdmin") });
const ANA = PESSOA_AURORA as ContextoColaborador;
const BIA: ContextoColaborador = { ...ANA, usuarioId: BRISA.colaborador, empresaId: BRISA.empresa, colaboradorId: BRISA.colaborador };
const RH = RH_AURORA as ContextoRh;
const CPF = cpfDeTeste(8001);
const SEM_COOKIE = new Headers();
let pasta: string;
let email: string;
let numero = 0;

beforeAll(async () => {
  pasta = await mkdtemp(path.join(tmpdir(), "familiar-"));
  Object.assign(process.env, {
    BANCO_URL_APP: inject("urlApp"),
    BANCO_URL_ENTRADA: inject("urlEntrada"),
    SITE_URL: "http://localhost:3000",
    ENTRADA_SEGREDO: "segredo-usado-somente-nos-testes-0000",
    CPF_SEGREDO: "segredo-usado-somente-nos-testes-1111",
    EMAIL_PASTA_LOCAL: pasta,
  });
  await Promise.all([dono.connect(), admin.connect()]);
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("DELETE FROM convite_familiar; DELETE FROM cupom; DELETE FROM registro_auditoria");
  await rm(path.join(pasta, "caixa.jsonl"), { force: true });
  email = `rui${++numero}@familia.example`; // o limite de tentativas é por e-mail
});
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  await encerrarEntrada();
  await encerrarBanco();
  await apagarDados(dono);
  await Promise.all([dono.end(), admin.end()]);
  await rm(pasta, { recursive: true });
});

type Mensagem = { para: string; assunto: string; texto: string };
async function mensagens(): Promise<Mensagem[]> {
  await Promise.all(depois.tarefas);
  const caixa = await readFile(path.join(pasta, "caixa.jsonl"), "utf8").catch(() => "");
  return caixa.split("\n").filter(Boolean).map((linha) => JSON.parse(linha));
}
async function convidar(apelido = "Rui", titular = ANA): Promise<string> {
  expect(await convidarFamiliar(titular, apelido)).toBe("ok");
  return (await listarFamiliares(titular)).findLast((familiar) => familiar.apelido === apelido)!.convite!.endereco.split("/").at(-1)!;
}
async function receberCodigo(convite: string, cpf = CPF, para = email): Promise<string> {
  expect(await pedirComoFamiliar(convite, { cpf, email: para })).toBe("ok");
  return (await mensagens()).filter((mensagem) => mensagem.para === para).at(-1)!.assunto.match(/\d{6}/)![0];
}
const entrar = async (convite: string, codigo: string, cpf = CPF, de = email) =>
  entrarComoFamiliar(convite, { cpf, email: de, codigo }, SEM_COOKIE);
/** Convida, entra e aceita os termos. */
async function trazer({ apelido = "Rui", cpf = CPF, de = email, titular = ANA } = {}) {
  const convite = await convidar(apelido, titular);
  const { resultado, cookies } = await entrar(convite, await receberCodigo(convite, cpf, de), cpf, de);
  expect(resultado).toBe("ok");
  const cookie = new Headers({ cookie: cookies.map((linha) => linha.split(";")[0]).join("; ") });
  await aceitarTermos((await obterSessao(cookie)) as ContextoColaborador, VERSAO_DOS_TERMOS);
  return { cookie, contexto: (await obterSessao(cookie)) as ContextoColaborador };
}
const acoes = async () => (await dono.query("SELECT acao FROM registro_auditoria ORDER BY id")).rows.map(({ acao }) => acao);
async function usarCupom(colaborador: string, codigo: string) {
  await dono.query("INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) VALUES ($1, $1, 'Centro', 'Santos', 'x') ON CONFLICT DO NOTHING", [MARCA]);
  await dono.query("INSERT INTO oferta_loja VALUES ($1, $2, $2) ON CONFLICT DO NOTHING", [OFERTA, MARCA]);
  await dono.query(
    `INSERT INTO cupom (empresa_id, colaborador_id, oferta_id, codigo, desconto_percent, expira_em, situacao, usado_em, loja_id, economia_centavos)
     SELECT empresa_id, id, $2, $3, 10, now(), 'usado', now(), $4, 100 FROM colaborador WHERE id = $1`,
    [colaborador, OFERTA, codigo, MARCA],
  );
}

it("o familiar entra pelo convite, aceita os termos e gera cupom", async () => {
  const { contexto } = await trazer();
  expect(contexto).toMatchObject({ papel: "colaborador", empresaId: AURORA.empresa, termosAceitos: true, familiar: true });
  expect(contexto.colaboradorId).not.toBe(ANA.colaboradorId);
  expect(await gerarCupom(contexto, OFERTA)).toMatchObject({ ok: true });
  expect(await listarFamiliares(ANA)).toEqual([{ id: expect.any(String), apelido: "Rui", convite: null }]);
  expect(await acoes()).toEqual(["familiar.convidado", "familiar.entrou", "cupom.gerado"]);
});

it("o funcionário convida até 3, contando convite sem resposta, mesmo com cliques simultâneos", async () => {
  const respostas = await Promise.all(["Um", "Dois", "Três", "Quatro", "Cinco"].map((apelido) => convidarFamiliar(ANA, `${apelido}`)));
  expect(respostas.filter((resposta) => resposta === "ok")).toHaveLength(FAMILIARES_POR_PESSOA);
  expect(FAMILIARES_POR_PESSOA).toBe(3);
  const [primeiro] = await listarFamiliares(ANA);
  expect(await removerFamiliar(BIA, primeiro!.id)).toBe(false);
  expect(await removerFamiliar(ANA, primeiro!.id)).toBe(true);
  expect(await convidarFamiliar(ANA, "Seis")).toBe("ok");
});

it.each(["", "   ", "a".repeat(41), "Rui 11987654321"])("recusa o nome %j", async (apelido) => {
  expect(await convidarFamiliar(ANA, apelido)).toBe("apelido_invalido");
});

it("familiar e RH não convidam ninguém", async () => {
  const { contexto } = await trazer();
  expect(await convidarFamiliar(contexto, "Outra pessoa")).toBe("limite");
  expect(await listarFamiliares(contexto)).toEqual([]);
  const doRh = await comContexto(RH, async (banco) => [
    (await banco.query("SELECT convidar_familiar('X', $1, 3) AS convidou", ["a".repeat(20)])).rows[0].convidou,
    (await banco.query("SELECT 1 FROM convite_familiar")).rowCount,
  ]);
  expect(doRh).toEqual([false, 0]);
});

it("o RH não vê o familiar em lugar nenhum nem alcança o cadastro dele", async () => {
  const antes = await buscarMinhaEmpresa(RH);
  const { contexto } = await trazer();
  await salvarPerfil(contexto, { nome: "Rui Exemplo", telefone: "", cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "" });
  expect(await buscarMinhaEmpresa(RH)).toEqual(antes);
  expect((await listarColaboradores(RH)).total).toBe(1);
  for (const busca of [email, CPF, "rui"]) expect((await listarColaboradores(RH, { busca })).total, busca).toBe(0);
  expect(await buscarFicha(RH, contexto.colaboradorId)).toBeNull();
  expect(await desligarColaborador(RH, contexto.colaboradorId)).toBe(false);
  expect(await refazerEntradaPorConvite(RH, contexto.colaboradorId)).toBe(false);
  expect((await listarColaboradores(RH, { situacao: "perfil_a_conferir" })).total).toBe(0);
  const linhas = await comContexto(RH, async (banco) => [
    (await banco.query("SELECT email FROM usuario ORDER BY 1")).rows.map((linha) => linha.email),
    (await banco.query("SELECT 1 FROM colaborador WHERE titular_id IS NOT NULL")).rowCount,
  ]);
  expect(linhas).toEqual([["pessoa@aurora.example", "rh@aurora.example"], 0]);
});

it("se o RH cadastra alguém que já é familiar, nada na resposta conta isso", async () => {
  await trazer();
  const semFamiliar = await cadastrarColaborador(RH, { email: "nova1@aurora.example", cpf: cpfDeTeste(8050) });
  const familiar = await cadastrarColaborador(RH, { email: "nova2@aurora.example", cpf: CPF });
  expect(familiar).toEqual(semFamiliar);
  expect(await listarFamiliares(ANA)).toMatchObject([{ convite: null }]);
});

it("quando o funcionário é desligado, os familiares perdem o acesso na mesma hora e não voltam com ele", async () => {
  const { cookie, contexto } = await trazer();
  const pendente = await convidar("Mãe");
  const codigo = await receberCodigo(pendente, cpfDeTeste(8002), `mae.${email}`);
  expect(await gerarCupom(contexto, OFERTA)).toMatchObject({ ok: true });
  expect(await desligarColaborador(RH, ANA.colaboradorId)).toBe(true);

  expect(await obterSessao(cookie)).toBeNull();
  expect(await gerarCupom(contexto, OFERTA)).toEqual({ ok: false, motivo: "colaborador_sem_acesso" });
  expect((await dono.query("SELECT situacao FROM cupom")).rows).toEqual([{ situacao: "cancelado" }]);
  expect((await entrar(pendente, codigo, cpfDeTeste(8002), `mae.${email}`)).resultado).toBe("convite_invalido");
  // Do familiar não sobra e-mail nem acesso.
  expect((await dono.query("SELECT 1 FROM usuario WHERE email = $1", [email])).rowCount).toBe(0);
  expect((await dono.query("SELECT email, usuario_id FROM colaborador WHERE id = $1", [contexto.colaboradorId])).rows).toEqual([{ email: null, usuario_id: null }]);

  await reativarColaborador(RH, ANA.colaboradorId);
  await aceitarTermos(ANA, VERSAO_DOS_TERMOS);
  expect(await listarFamiliares(ANA)).toEqual([]);
  expect(await obterSessao(cookie)).toBeNull();
});

it("um desligamento simultâneo não deixa familiar com acesso", async () => {
  const convite = await convidar();
  const codigo = await receberCodigo(convite);
  await Promise.all([entrar(convite, codigo).catch(() => null), desligarColaborador(RH, ANA.colaboradorId)]);
  expect((await dono.query("SELECT 1 FROM colaborador WHERE titular_id IS NOT NULL AND situacao <> 'desligado'")).rowCount).toBe(0);
  expect((await dono.query("SELECT 1 FROM convite_familiar")).rowCount).toBe(0);
});

it("o funcionário tira o acesso de quem convidou, e só dele", async () => {
  const { cookie } = await trazer();
  const [familiar] = await listarFamiliares(ANA);
  expect(await removerFamiliar(BIA, familiar!.id)).toBe(false);
  expect(await removerFamiliar(RH as never, familiar!.id)).toBe(false);
  expect(await obterSessao(cookie)).not.toBeNull();
  expect(await removerFamiliar(ANA, familiar!.id)).toBe(true);
  expect(await removerFamiliar(ANA, familiar!.id)).toBe(false);
  expect(await obterSessao(cookie)).toBeNull();
  expect(await acoes()).toEqual(["familiar.convidado", "familiar.entrou", "familiar.removido"]);
});

it("o familiar sai do clube sozinho; o funcionário não usa essa saída", async () => {
  const { cookie, contexto } = await trazer();
  await sairDoClube(ANA);
  await sairDoClube(contexto);
  expect(await obterSessao(cookie)).toBeNull();
  expect(await listarFamiliares(ANA)).toEqual([]);
  expect((await dono.query("SELECT situacao FROM colaborador WHERE id = $1", [ANA.colaboradorId])).rows).toEqual([{ situacao: "ativo" }]);
});

it("quem volta como familiar não vê o que a conta anterior usou, mas o limite por pessoa continua", async () => {
  const { contexto } = await trazer();
  await usarCupom(contexto.colaboradorId, "USADO");
  await removerFamiliar(ANA, (await listarFamiliares(ANA))[0]!.id);
  const volta = await trazer({ apelido: "Rui de novo", de: `volta.${email}` });
  expect(volta.contexto.colaboradorId).toBe(contexto.colaboradorId);
  const visto = await comContexto(volta.contexto, async (banco) => [
    (await banco.query("SELECT 1 FROM meus_usos()")).rowCount,
    (await banco.query("SELECT 1 FROM cupom")).rowCount,
  ]);
  expect(visto).toEqual([0, 0]);
  expect(await gerarCupom(volta.contexto, OFERTA)).toEqual({ ok: false, motivo: "limite_por_pessoa" });
  // O funcionário tem o próprio limite.
  expect(await gerarCupom(ANA, OFERTA)).toMatchObject({ ok: true });
});

it("CPF ou e-mail que já tem conta não entra de novo, e a tela responde igual", async () => {
  await cadastrarColaborador(RH, { email: "colega@aurora.example", cpf: cpfDeTeste(8003) });
  const convite = await convidar();
  for (const [cpf, de] of [[cpfDeTeste(8003), email], [CPF, "pessoa@brisa.example"]] as const) {
    expect(await pedirComoFamiliar(convite, { cpf, email: de })).toBe("ok");
    const recebidas = (await mensagens()).filter(({ para }) => para === de);
    expect(recebidas).toHaveLength(1);
    expect(recebidas[0]!.assunto).toContain("Não deu para criar");
    expect(JSON.stringify(recebidas)).not.toMatch(/\d{6}/);
    expect((await entrar(convite, "123456", cpf, de)).resultado).toBe("codigo_invalido");
  }
});

it("o código vale só para o CPF e o e-mail que o pediram, por 10 minutos, e o convite serve uma vez", async () => {
  const convite = await convidar();
  const codigo = await receberCodigo(convite);
  expect((await entrar(convite, codigo, cpfDeTeste(8004))).resultado).toBe("codigo_invalido");
  expect((await entrar(convite, codigo, CPF, `outro.${email}`)).resultado).toBe("codigo_invalido");
  await dono.query("UPDATE convite_familiar SET prova_expira_em = prova_expira_em - interval '10 minutes'");
  expect((await entrar(convite, codigo)).resultado).toBe("codigo_invalido");
  const novo = await receberCodigo(convite);
  const respostas = await Promise.all([entrar(convite, novo), entrar(convite, novo)]);
  expect(respostas.filter(({ resultado }) => resultado === "ok")).toHaveLength(1);
  expect(await buscarConviteDeFamiliar(convite)).toBeNull();
});

it("a mesma pessoa em dois convites ao mesmo tempo ganha um acesso só", async () => {
  const [um, dois] = [await convidar("Um"), await convidar("Dois")];
  const outro = `outro.${email}`;
  const [a, b] = [await receberCodigo(um), await receberCodigo(dois, CPF, outro)];
  const respostas = await Promise.all([entrar(um, a), entrar(dois, b, CPF, outro)]);
  expect(respostas.map(({ resultado }) => resultado).sort()).toEqual(["codigo_invalido", "ok"]);
  expect((await dono.query("SELECT 1 FROM usuario WHERE email LIKE '%@familia.example'")).rowCount).toBe(1);
});

it("5 erros bloqueiam o e-mail, mesmo com o código certo", async () => {
  const convite = await convidar();
  const codigo = await receberCodigo(convite);
  const errado = codigo === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i++) expect((await entrar(convite, errado)).resultado).toBe("codigo_invalido");
  expect((await entrar(convite, codigo)).resultado).toBe("bloqueado");
});

it("convite vencido, cancelado, de empresa suspensa ou na demonstração não deixa entrar", async () => {
  const convite = await convidar();
  const codigo = await receberCodigo(convite);
  const invalido = async () => {
    expect((await entrar(convite, codigo)).resultado).toBe("convite_invalido");
    expect(await pedirComoFamiliar(convite, { cpf: CPF, email })).toBe("convite_invalido");
  };
  vi.stubEnv("DEMONSTRACAO", "1");
  await invalido();
  vi.unstubAllEnvs();
  await dono.query("UPDATE empresa SET situacao = 'suspensa' WHERE id = $1", [AURORA.empresa]);
  await invalido();
  await dono.query("UPDATE empresa SET situacao = 'ativa'; UPDATE convite_familiar SET expira_em = now()");
  await invalido();
  expect((await listarFamiliares(ANA))[0]!.convite!.vencido).toBe(true);
  await dono.query("UPDATE convite_familiar SET expira_em = now() + interval '1 day'");
  await removerFamiliar(ANA, (await listarFamiliares(ANA))[0]!.id);
  await invalido();
});

it("a entrada não lê a tabela de convites, e o funcionário não lê a prova do código nem o cadastro do familiar", async () => {
  await trazer();
  const entrada = new pg.Client({ connectionString: inject("urlEntrada") });
  await entrada.connect();
  await expect(entrada.query("SELECT 1 FROM convite_familiar")).rejects.toMatchObject({ code: "42501" });
  await entrada.end();
  await expect(comContexto(ANA, (banco) => banco.query("SELECT prova FROM convite_familiar"))).rejects.toMatchObject({ code: "42501" });
  expect((await comContexto(ANA, (banco) => banco.query("SELECT id FROM colaborador"))).rows).toEqual([{ id: ANA.colaboradorId }]);
});

it("no relatório do RH, funcionário e familiares contam como uma pessoa, e o familiar não entra na adesão nem no custo", async () => {
  // 9 funcionários e 9 familiares: 18 contas, mas só 9 famílias. O grupo continua pequeno demais.
  await dono.query("DELETE FROM relatorio_mensal; DELETE FROM adesao_mensal; DELETE FROM mes_fechado; UPDATE empresa SET preco_centavos = 400");
  await dono.query("DELETE FROM colaborador WHERE empresa_id = $1", [AURORA.empresa]);
  await dono.query("INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) VALUES ($1, $1, 'Centro', 'Santos', 'x')", [MARCA]);
  await dono.query("INSERT INTO oferta_loja VALUES ($1, $2, $2)", [OFERTA, MARCA]);
  const criarFamilia = async (n: number) => {
    const { rows } = await dono.query(
      `INSERT INTO colaborador (empresa_id, email, cpf_hmac, situacao, termos_aceitos_em, termos_versao)
       VALUES ($1, $2, convert_to($2, 'UTF8'), 'ativo', now(), 'teste') RETURNING id`,
      [AURORA.empresa, `p${n}@teste.example`],
    );
    await dono.query(
      `WITH f AS (INSERT INTO colaborador (empresa_id, titular_id, cpf_hmac, situacao, termos_aceitos_em, termos_versao)
                  VALUES ($1, $2, convert_to($3, 'UTF8'), 'ativo', now(), 'teste') RETURNING id)
       INSERT INTO cupom (empresa_id, colaborador_id, oferta_id, codigo, desconto_percent, expira_em, situacao, usado_em, loja_id, economia_centavos)
       SELECT $1, id, $4, gen_random_uuid()::text, 10, '2026-11-15', 'usado', '2026-11-15T12:00:00Z', $5, 100
         FROM (SELECT id FROM f UNION ALL SELECT $2::uuid) pessoas`,
      [AURORA.empresa, rows[0].id, `f${n}`, OFERTA, MARCA],
    );
  };
  const fechar = async () => {
    await dono.query("DELETE FROM relatorio_mensal; DELETE FROM adesao_mensal; DELETE FROM mes_fechado");
    await admin.query("SELECT fechar_mes('2026-11-01')");
    return [
      (await dono.query("SELECT pessoas, cupons_usados, economia_centavos::int AS economia FROM relatorio_mensal")).rows,
      (await dono.query("SELECT elegiveis, custo_centavos::int AS custo FROM adesao_mensal")).rows,
    ];
  };
  for (let n = 1; n <= 9; n++) await criarFamilia(n);
  expect(await fechar()).toEqual([[], []]);
  await criarFamilia(10);
  expect(await fechar()).toEqual([[{ pessoas: 10, cupons_usados: 20, economia: 2000 }], [{ elegiveis: 10, custo: 4000 }]]);
  await dono.query("DELETE FROM mes_fechado");
});

it("recusas do funcionário e do familiar contam como uma: a promoção continua no ar", async () => {
  const { contexto } = await trazer();
  const recusar = async (quem: ContextoColaborador) => {
    const cupom = await gerarCupom(quem, OFERTA);
    if (!cupom.ok) throw new Error(cupom.motivo);
    const { rows } = await comContexto(quem, (banco) => banco.query("SELECT responder_cupom($1, false, NULL) AS ok", [cupom.cupomId]));
    expect(rows[0].ok).toBe(true);
  };
  const suspensa = async () => (await dono.query("SELECT suspensa_em IS NOT NULL AS s FROM oferta WHERE id = $1", [OFERTA])).rows[0].s;
  await recusar(ANA);
  await recusar(contexto);
  expect(await suspensa()).toBe(false);
  await recusar(BIA);
  expect(await suspensa()).toBe(true);
});
