import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from "vitest";
import type { ContextoAdmin } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { buscarParaEditar, editarEmpresa, mudarSituacaoDaEmpresa } from "../../src/empresas/editar-empresa";
import { reenviarConvite } from "../../src/empresas/convite";
import { buscarContexto } from "../../src/entrada/contexto";
import { darAcesso, listarEquipe, retirarAcesso } from "../../src/equipe/equipe";
import { editarLoja, listarLojasDaMarca } from "../../src/lojas/equipe";
import { buscarParaEditar as buscarMarca, editarMarca } from "../../src/marcas/marcas";
import { listarTodas, mudarOferta } from "../../src/ofertas/equipe";
import { listarEmAnalise } from "../../src/ofertas/aprovacao";
import { buscarParaEditar as buscarOferta, buscarVersao, editarOferta, retomarOferta } from "../../src/ofertas/ofertas";
import { ADMIN, apagarDados, AURORA, criarDados, MARCA, OFERTA, PARCEIRO, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const entrada = new pg.Pool({ connectionString: inject("urlEntrada"), max: 1 });
const LOJA = "cccccccc-0000-4000-8000-000000000002";
const CNPJ = "11.222.333/0001-81";
const OUTRO_CNPJ = "12.ABC.345/01DE-35";
let pasta: string;

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.BANCO_URL_ADMIN = inject("urlAdmin");
  process.env.BANCO_URL_PARCEIRO = inject("urlParceiro");
  process.env.SITE_URL = "http://localhost:3000";
  await dono.connect();
});
beforeEach(async () => {
  delete process.env.DEMONSTRACAO;
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query(`
    INSERT INTO usuario (id, email, papel) VALUES ('${ADMIN.usuarioId}', 'admin@vantae.example', 'admin');
    INSERT INTO usuario (id, email, papel, marca_id) VALUES ('${PARCEIRO.usuarioId}', 'parceiro@mercado.example', 'parceiro', '${MARCA}');
    INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) VALUES ('${LOJA}', '${MARCA}', 'Centro', 'Santos', 'resumo');
    DELETE FROM registro_auditoria`);
  pasta = await mkdtemp(path.join(tmpdir(), "emails-"));
  process.env.EMAIL_PASTA_LOCAL = pasta;
  return () => rm(pasta, { recursive: true });
});
afterAll(async () => {
  delete process.env.DEMONSTRACAO;
  await encerrarBanco();
  await entrada.end();
  await apagarDados(dono);
  await dono.end();
});

const caixa = async () => readFile(path.join(pasta, "caixa.jsonl"), "utf8").catch(() => "");
const acoes = async () => (await dono.query("SELECT ator, acao FROM registro_auditoria ORDER BY id")).rows;
const feitas = async () => (await acoes()).map(({ acao }) => acao);
const usuarioDe = async (email: string): Promise<string | undefined> =>
  (await dono.query("SELECT id FROM usuario WHERE email = $1", [email])).rows[0]?.id;
const abrirSessao = (usuarioId: string) =>
  dono.query("INSERT INTO sessao (usuario_id, token, expira_em) VALUES ($1, gen_random_uuid(), now() + interval '1 day')", [usuarioId]);
const sessoesDe = async (usuarioId: string) =>
  (await dono.query("SELECT count(*)::int AS n FROM sessao WHERE usuario_id = $1", [usuarioId])).rows[0].n;

it("um Admin dá acesso a outra pessoa, que entra como Admin", async () => {
  expect(await darAcesso(ADMIN, " Dev@vantae.example ")).toEqual({ ok: true, conviteEnviado: true });
  expect(await caixa()).toContain("dev@vantae.example");
  const usuarioId = (await usuarioDe("dev@vantae.example"))!;
  expect(await buscarContexto(entrada, usuarioId)).toEqual({ papel: "admin", usuarioId });
  expect(await listarEquipe(ADMIN)).toEqual([
    { id: ADMIN.usuarioId, email: "admin@vantae.example", voce: true },
    { id: usuarioId, email: "dev@vantae.example", voce: false },
  ]);
  expect(await acoes()).toEqual([{ ator: `admin:${ADMIN.usuarioId}`, acao: "acesso.dado" }]);
});

it("recusa e-mail inválido ou que já tem acesso", async () => {
  expect(await darAcesso(ADMIN, "sem-arroba")).toEqual({ ok: false, motivo: "invalido" });
  expect(await darAcesso(ADMIN, "rh@aurora.example")).toEqual({ ok: false, motivo: "repetido" });
  expect(await listarEquipe(ADMIN)).toHaveLength(1);
});

it("retirar o acesso derruba a sessão na hora, e ninguém retira o próprio", async () => {
  await darAcesso(ADMIN, "dev@vantae.example");
  const dev = (await usuarioDe("dev@vantae.example"))!;
  await abrirSessao(dev);
  await expect(retirarAcesso(ADMIN, ADMIN.usuarioId)).resolves.toBe(false);
  expect(await retirarAcesso(ADMIN, dev)).toBe(true);
  expect(await sessoesDe(dev)).toBe(0);
  expect(await buscarContexto(entrada, dev)).toBeNull();
  expect(await retirarAcesso(ADMIN, dev)).toBe(false);
  expect(await retirarAcesso(ADMIN, AURORA.rh)).toBe(false);
  expect(await feitas()).toEqual(["acesso.dado", "acesso.retirado"]);
});

it("se dois Admins se retiram ao mesmo tempo, sobra um", async () => {
  await darAcesso(ADMIN, "dev@vantae.example");
  const dev = (await usuarioDe("dev@vantae.example"))!;
  const respostas = await Promise.all([
    retirarAcesso(ADMIN, dev),
    retirarAcesso({ papel: "admin", usuarioId: dev }, ADMIN.usuarioId),
  ]);
  expect(respostas.filter(Boolean)).toHaveLength(1);
  expect((await dono.query("SELECT 1 FROM usuario WHERE papel = 'admin'")).rowCount).toBe(1);
});

it("o banco impede a equipe de apagar a conta de um funcionário ou a própria", async () => {
  for (const id of [AURORA.colaborador, ADMIN.usuarioId]) {
    const { rowCount } = await comContexto(ADMIN, (banco) => banco.query("DELETE FROM usuario WHERE id = $1", [id]));
    expect(rowCount, id).toBe(0);
  }
});

it("na demonstração, a equipe não muda", async () => {
  await darAcesso(ADMIN, "dev@vantae.example");
  process.env.DEMONSTRACAO = "1";
  expect(await darAcesso(ADMIN, "visita@vantae.example")).toEqual({ ok: false, motivo: "demonstracao" });
  expect(await retirarAcesso(ADMIN, (await usuarioDe("dev@vantae.example"))!)).toBe(false);
  expect(await listarEquipe(ADMIN)).toHaveLength(2);
});

it("edita a empresa sem mexer no acesso do RH", async () => {
  const dados = { nome: "Empresa Nova Aurora", cnpj: CNPJ, emailDoRh: "rh@aurora.example", preco: "" };
  expect(await editarEmpresa(ADMIN, AURORA.empresa, dados)).toEqual({ ok: true });
  expect(await buscarParaEditar(ADMIN, AURORA.empresa)).toEqual({ ...dados, cnpj: "11222333000181" });
  expect(await usuarioDe("rh@aurora.example")).toBe(AURORA.rh);
  expect(await caixa()).toBe("");
  expect(await feitas()).toEqual(["empresa.editada"]);
});

it("trocar o e-mail do RH tira o acesso de quem saiu e convida quem entrou", async () => {
  await abrirSessao(AURORA.rh);
  const dados = { nome: "Empresa Aurora", cnpj: CNPJ, emailDoRh: "novo.rh@aurora.example", preco: "" };
  expect(await editarEmpresa(ADMIN, AURORA.empresa, dados)).toEqual({ ok: true, conviteEnviado: true });
  expect(await sessoesDe(AURORA.rh)).toBe(0);
  expect(await buscarContexto(entrada, AURORA.rh)).toBeNull();
  const novo = (await usuarioDe("novo.rh@aurora.example"))!;
  expect(await buscarContexto(entrada, novo)).toEqual({ papel: "rh", usuarioId: novo, empresaId: AURORA.empresa });
  expect(await caixa()).toContain("novo.rh@aurora.example");
  expect(await feitas()).toEqual(["empresa.editada", "acesso.dado", "acesso.retirado"]);
});

it("edição com dado inválido ou repetido não grava nada", async () => {
  await dono.query("UPDATE empresa SET cnpj = '11222333000181' WHERE nome = 'Empresa Brisa'");
  const editar = (mudanca: object) =>
    editarEmpresa(ADMIN, AURORA.empresa, { nome: "Outro nome", cnpj: OUTRO_CNPJ, emailDoRh: "rh@aurora.example", preco: "", ...mudanca });
  expect(await editar({ nome: " ", cnpj: "1", emailDoRh: "x", preco: "" })).toEqual({
    ok: false,
    erros: { nome: "invalido", cnpj: "invalido", emailDoRh: "invalido" },
  });
  expect(await editar({ cnpj: CNPJ })).toEqual({ ok: false, erros: { cnpj: "repetido" } });
  expect(await editar({ emailDoRh: "pessoa@aurora.example" })).toEqual({ ok: false, erros: { emailDoRh: "repetido" } });
  expect(await buscarParaEditar(ADMIN, AURORA.empresa)).toMatchObject({ nome: "Empresa Aurora", emailDoRh: "rh@aurora.example" });
  expect(await buscarContexto(entrada, AURORA.rh)).toEqual(RH_AURORA);
  expect(await feitas()).toEqual([]);
  expect(await editarEmpresa(ADMIN, "nao-existe", { nome: "X", cnpj: OUTRO_CNPJ, emailDoRh: "x@x.example", preco: "" })).toEqual({
    ok: false,
    inexistente: true,
  });
});

it("suspender a empresa corta RH e funcionários na hora; reativar devolve", async () => {
  expect(await mudarSituacaoDaEmpresa(ADMIN, AURORA.empresa, false)).toBe(true);
  expect(await mudarSituacaoDaEmpresa(ADMIN, AURORA.empresa, false)).toBe(false);
  expect(await buscarContexto(entrada, AURORA.rh)).toBeNull();
  expect(await buscarContexto(entrada, AURORA.colaborador)).toBeNull();
  expect(await reenviarConvite(ADMIN, AURORA.empresa)).toBe(false);
  expect(await mudarSituacaoDaEmpresa(ADMIN, AURORA.empresa, true)).toBe(true);
  expect(await buscarContexto(entrada, AURORA.rh)).toEqual(RH_AURORA);
  expect(await feitas()).toEqual(["empresa.suspensa", "empresa.reativada"]);
});

it("edita a marca, com CNPJ, e troca o Parceiro", async () => {
  expect(await buscarMarca(ADMIN, MARCA)).toMatchObject({ cnpj: "" });
  await abrirSessao(PARCEIRO.usuarioId);
  const dados = { nome: "Mercado Novo", cnpj: CNPJ, emailDoParceiro: "outra@mercado.example" };
  expect(await editarMarca(ADMIN, MARCA, dados)).toEqual({ ok: true, conviteEnviado: true });
  expect(await buscarMarca(ADMIN, MARCA)).toEqual({ ...dados, cnpj: "11222333000181" });
  expect(await sessoesDe(PARCEIRO.usuarioId)).toBe(0);
  expect(await buscarContexto(entrada, PARCEIRO.usuarioId)).toBeNull();
  const novo = (await usuarioDe("outra@mercado.example"))!;
  expect(await buscarContexto(entrada, novo)).toEqual({ papel: "parceiro", usuarioId: novo, marcaId: MARCA });
  expect(await feitas()).toEqual(["marca.editada", "acesso.dado", "acesso.retirado"]);
});

it("corrige a loja e mantém o código do caixa", async () => {
  expect(await editarLoja(ADMIN, MARCA, LOJA, { nome: "Gonzaga", cidade: "" })).toEqual({ ok: false, erros: { cidade: "invalido" } });
  expect(await editarLoja(ADMIN, MARCA, LOJA, { nome: " Gonzaga ", cidade: "Santos" })).toEqual({ ok: true });
  expect(await listarLojasDaMarca(ADMIN, MARCA)).toEqual([{ id: LOJA, nome: "Gonzaga", cidade: "Santos" }]);
  expect((await dono.query("SELECT codigo_hash FROM loja")).rows).toEqual([{ codigo_hash: "resumo" }]);
  expect(await editarLoja(ADMIN, AURORA.empresa, LOJA, { nome: "X", cidade: "Y" })).toEqual({ ok: false, inexistente: true });
  expect(await feitas()).toEqual(["loja.editada"]);
});

it("pausa, retoma e encerra a promoção; o Parceiro não reabre a encerrada", async () => {
  const situacao = async () => (await listarTodas(ADMIN)).find(({ id }) => id === OFERTA)?.situacao;
  expect(await mudarOferta(ADMIN, OFERTA, "pausar")).toBe(true);
  expect(await mudarOferta(ADMIN, OFERTA, "pausar")).toBe(false);
  expect(await mudarOferta(ADMIN, OFERTA, "retomar")).toBe(true);
  expect(await mudarOferta(ADMIN, OFERTA, "encerrar")).toBe(true);
  expect(await mudarOferta(ADMIN, OFERTA, "retomar")).toBe(false);
  expect(await retomarOferta(PARCEIRO, OFERTA)).toBe(false);
  await expect(
    comContexto(PARCEIRO, (banco) => banco.query("UPDATE oferta SET situacao = 'publicada' WHERE id = $1", [OFERTA])),
  ).rejects.toMatchObject({ code: "42501" });
  expect(await situacao()).toBe("encerrada");
  expect(await feitas()).toEqual(["oferta.pausada", "oferta.publicada", "oferta.encerrada"]);
});

it("a mudança que espera aprovação não aparece como outra promoção", async () => {
  await dono.query(`
    INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, edicao_de)
    SELECT marca_id, 'Título pedido', categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, id
      FROM oferta WHERE id = '${OFERTA}'`);
  expect((await listarTodas(ADMIN)).map(({ id }) => id)).toEqual([OFERTA]);
});

describe("a equipe edita o conteúdo da promoção", () => {
  const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const abrir = async () => ({ ...(await buscarOferta(ADMIN, OFERTA))!, versao: (await buscarVersao(ADMIN, OFERTA))! });
  const noAr = async () =>
    (await dono.query("SELECT titulo, desconto_percent AS desconto, situacao, emitidos FROM oferta WHERE edicao_de IS NULL")).rows;
  beforeEach(async () => {
    await dono.query(`INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) VALUES ('${OFERTA}', '${LOJA}', '${MARCA}');
      UPDATE oferta SET emitidos = 2; DELETE FROM registro_auditoria`);
  });

  it("na promoção do ar, a mudança vale na hora e o cupom gerado mantém o desconto", async () => {
    const { campos, lojas, versao } = await abrir();
    const novos = { ...campos, titulo: "25% na compra", desconto: "25", descricao: "Texto da equipe" };
    expect(await editarOferta(ADMIN, OFERTA, novos, lojas, JPEG, versao)).toEqual({ ok: true });
    expect(await noAr()).toEqual([{ titulo: "25% na compra", desconto: 25, situacao: "publicada", emitidos: 2 }]);
    expect(await listarEmAnalise(ADMIN)).toEqual([]);
    expect((await dono.query("SELECT DISTINCT desconto_percent AS desconto FROM cupom")).rows).toEqual([{ desconto: 10 }]);
    expect((await dono.query("SELECT marca_id FROM imagem_da_oferta")).rows).toEqual([{ marca_id: MARCA }]);
    expect((await acoes()).at(-1)).toEqual({ ator: `admin:${ADMIN.usuarioId}`, acao: "oferta.alterada" });
  });

  it("aplica a mudança que o Parceiro pediu, com os ajustes da equipe", async () => {
    const { campos, lojas } = await abrir();
    await editarOferta(PARCEIRO, OFERTA, { ...campos, titulo: "Pedido", desconto: "30" }, lojas);
    const pedido = await abrir();
    expect(pedido).toMatchObject({ pendente: true, campos: { titulo: "Pedido", desconto: "30" } });
    const ajustado = { ...pedido.campos, titulo: "Ajustado" };
    expect(await editarOferta(ADMIN, OFERTA, ajustado, pedido.lojas, "manter", pedido.versao)).toEqual({ ok: true });
    expect(await noAr()).toMatchObject([{ titulo: "Ajustado", desconto: 30 }]);
    expect((await dono.query("SELECT count(*)::int AS n FROM oferta")).rows).toEqual([{ n: 1 }]);
  });

  it("não apaga o que outra pessoa mudou depois que a equipe abriu a tela", async () => {
    const { campos, lojas, versao } = await abrir();
    await editarOferta(PARCEIRO, OFERTA, { ...campos, titulo: "Pedido" }, lojas);
    const salvar = (lida?: string) => editarOferta(ADMIN, OFERTA, { ...campos, titulo: "Antigo" }, lojas, "manter", lida);
    expect(await salvar(versao)).toEqual({ ok: false, indisponivel: true });
    expect(await salvar()).toEqual({ ok: false, indisponivel: true });
    expect(await abrir()).toMatchObject({ campos: { titulo: "Pedido" } });
  });

  it("um cupom gerado com a tela aberta não atrapalha", async () => {
    const { campos, lojas, versao } = await abrir();
    await dono.query("UPDATE oferta SET emitidos = emitidos + 1");
    expect(await editarOferta(ADMIN, OFERTA, campos, lojas, "manter", versao)).toEqual({ ok: true });
  });

  it("a que espera aprovação muda e continua na fila; a encerrada não se edita", async () => {
    await dono.query("DELETE FROM cupom; UPDATE oferta SET situacao = 'em_analise'; DELETE FROM registro_auditoria");
    const { campos, lojas, versao } = await abrir();
    expect(await editarOferta(ADMIN, OFERTA, { ...campos, titulo: "Revisado" }, lojas, "manter", versao)).toEqual({ ok: true });
    expect(await noAr()).toMatchObject([{ titulo: "Revisado", situacao: "em_analise" }]);
    expect(await feitas()).toEqual(["oferta.alterada"]);
    await dono.query("UPDATE oferta SET situacao = 'encerrada'");
    expect(await buscarOferta(ADMIN, OFERTA)).toBeNull();
    const versaoFinal = (await buscarVersao(ADMIN, OFERTA))!;
    expect(await editarOferta(ADMIN, OFERTA, campos, lojas, "manter", versaoFinal)).toEqual({ ok: false, indisponivel: true });
  });

  it("recusa loja de outra marca", async () => {
    const { campos, versao } = await abrir();
    const outra = "cccccccc-0000-4000-8000-000000000009";
    await dono.query(`INSERT INTO marca (id, nome) VALUES ('${outra}', 'Outra');
      INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) VALUES ('${outra}', '${outra}', 'Alheia', 'Santos', 'y')`);
    expect(await editarOferta(ADMIN, OFERTA, campos, [outra], "manter", versao)).toEqual({ ok: false, erros: { lojas: "invalido" } });
  });
});

it.each([RH_AURORA, PESSOA_AURORA, PARCEIRO])("o banco impede $papel de fazer o que é da equipe", async (contexto) => {
  const intruso = contexto as unknown as ContextoAdmin;
  const negado = { code: "42501" };
  await expect(darAcesso(intruso, "eu@vantae.example")).rejects.toMatchObject(negado);
  await expect(retirarAcesso(intruso, ADMIN.usuarioId)).rejects.toMatchObject(negado);
  await expect(mudarSituacaoDaEmpresa(intruso, AURORA.empresa, false)).rejects.toMatchObject(negado);
  await expect(editarLoja(intruso, MARCA, LOJA, { nome: "X", cidade: "Y" })).rejects.toMatchObject(negado);
  const dados = { nome: "X", cnpj: CNPJ, emailDoParceiro: "x@x.example" };
  await expect(editarMarca(intruso, MARCA, dados)).rejects.toMatchObject(negado);
});

it("o valor por pessoa é gravado em centavos, pode ficar em branco e recusa texto que não é valor", async () => {
  const dados = { nome: "Empresa Aurora", cnpj: CNPJ, emailDoRh: "rh@aurora.example" };
  const preco = async () => (await buscarParaEditar(ADMIN, AURORA.empresa))?.preco;
  expect(await editarEmpresa(ADMIN, AURORA.empresa, { ...dados, preco: "R$ 4,5" })).toEqual({ ok: true });
  expect(await preco()).toBe("4,50");
  expect(await editarEmpresa(ADMIN, AURORA.empresa, { ...dados, preco: "quatro" })).toEqual({ ok: false, erros: { preco: "invalido" } });
  expect(await preco()).toBe("4,50");
  expect(await editarEmpresa(ADMIN, AURORA.empresa, { ...dados, preco: " " })).toEqual({ ok: true });
  expect(await preco()).toBe("");
});
