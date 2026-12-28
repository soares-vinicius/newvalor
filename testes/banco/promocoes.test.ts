import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from "vitest";
import { VISITANTE, type ContextoAdmin, type ContextoColaborador, type ContextoParceiro } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { hojeEmSaoPaulo } from "../../src/comum/formatar";
import { listarCupons } from "../../src/cupons/cupons";
import { aprovarOferta, devolverOferta, listarEmAnalise } from "../../src/ofertas/aprovacao";
import { buscarCondicoes, buscarNoMapa, buscarOfertas, buscarPublica, listarPublicas } from "../../src/ofertas/buscar";
import { listarMudancas } from "../../src/ofertas/mudancas";
import {
  buscarParaEditar,
  descartarEdicao,
  editarOferta,
  enviarOferta,
  listarOfertas,
  pausarOferta,
  retomarOferta,
} from "../../src/ofertas/ofertas";
import { ADMIN, apagarDados, criarDados, MARCA, OFERTA, PARCEIRO, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const LOJA = "cccccccc-0000-4000-8000-000000000002";
const LOJA_ALHEIA = "cccccccc-0000-4000-8000-000000000008";
const PESSOA = PESSOA_AURORA as ContextoColaborador;
const OUTRO: ContextoParceiro = {
  papel: "parceiro",
  usuarioId: "cccccccc-0000-4000-8000-000000000007",
  marcaId: "cccccccc-0000-4000-8000-000000000009",
};
const CAMPOS = {
  titulo: "20% no jantar",
  categoria: "alimentacao",
  tipo: "percentual",
  cashback: "",
  desconto: "20",
  descontoEmReais: "",
  leve: "",
  pague: "",
  beneficio: "",
  validade: "2099-12-31",
  limiteTotal: "50",
  limitePorPessoa: "2",
  descricao: "",
  naoValePara: "",
  precoInicial: "",
  forma: "cupom",
  codigoPromocional: "",
  imagemDescricao: "",
  etiquetas: "",
  publica: "",
  tituloBusca: "",
  descricaoBusca: "",
};

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.BANCO_URL_ADMIN = inject("urlAdmin");
  process.env.BANCO_URL_PARCEIRO = inject("urlParceiro");
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  // A oferta dos dados de exemplo só atrapalharia a contagem.
  await dono.query(`DELETE FROM cupom; DELETE FROM oferta; DELETE FROM imagem_da_oferta;
    INSERT INTO marca (id, nome) VALUES ('${OUTRO.marcaId}', 'Outra Marca');
    INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) VALUES
      ('${LOJA}', '${MARCA}', 'Centro', 'São Paulo', 'x'), ('${LOJA_ALHEIA}', '${OUTRO.marcaId}', 'Alheia', 'Santos', 'y');
    DELETE FROM registro_auditoria`);
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

const DEPOIS = { ...CAMPOS, titulo: "30% no jantar", desconto: "30" };
const catalogo = async (contexto = PESSOA_AURORA) =>
  (await comContexto(contexto, (banco) => banco.query("SELECT o.titulo FROM oferta o JOIN oferta_loja ol ON ol.oferta_id = o.id"))).rows;
const gerarCupom = (id: string) => comContexto(PESSOA_AURORA, (banco) => banco.query("SELECT gerar_cupom($1)", [id]));
const acoes = async () => (await dono.query("SELECT ator, acao FROM registro_auditoria ORDER BY id")).rows;
const NA_TELA = [{ titulo: CAMPOS.titulo }];

async function enviar(): Promise<string> {
  expect(await enviarOferta(PARCEIRO, CAMPOS, [LOJA])).toEqual({ ok: true });
  return (await listarOfertas(PARCEIRO))[0]!.id;
}
async function publicar(): Promise<string> {
  const id = await enviar();
  expect(await aprovarOferta(ADMIN, id, 1)).toBe(true);
  return id;
}

it("a promoção só aparece e só gera cupom depois que a equipe aprova", async () => {
  const id = await enviar();
  expect(await catalogo()).toEqual([]);
  expect(await catalogo(RH_AURORA)).toEqual([]);
  await expect(gerarCupom(id)).rejects.toThrow("oferta_indisponivel");

  const [naFila] = await listarEmAnalise(ADMIN);
  expect(naFila).toMatchObject({ id, marca: "Mercado Exemplo", desconto: 20, envio: 1, lojas: ["Centro, São Paulo"] });
  expect(await aprovarOferta(ADMIN, id, naFila!.envio)).toBe(true);

  expect(await catalogo()).toEqual(NA_TELA);
  expect(await catalogo(RH_AURORA)).toEqual(NA_TELA);
  expect(await listarEmAnalise(ADMIN)).toEqual([]);
  await gerarCupom(id);
  expect((await acoes()).slice(0, 2)).toEqual([
    { ator: `parceiro:${PARCEIRO.usuarioId}`, acao: "oferta.em_analise" },
    { ator: `admin:${ADMIN.usuarioId}`, acao: "oferta.publicada" },
  ]);
});

it("recusa promoção incompleta, com validade no passado ou sem loja", async () => {
  const vazio = { ...CAMPOS, titulo: "", categoria: "", desconto: "", validade: "", limiteTotal: "", limitePorPessoa: "" };
  const resposta = await enviarOferta(PARCEIRO, vazio, []);
  expect(resposta).toMatchObject({
    ok: false,
    erros: { desconto: "invalido", validade: "invalido", limitePorPessoa: "invalido", lojas: "invalido" },
  });
  const ontem = hojeEmSaoPaulo(new Date(Date.now() - 86_400_000));
  expect(await enviarOferta(PARCEIRO, { ...CAMPOS, validade: ontem }, [LOJA])).toEqual({ ok: false, erros: { validade: "passado" } });
  expect(await listarOfertas(PARCEIRO)).toEqual([]);
});

it("vale até o fim do dia escolhido, em São Paulo", async () => {
  await enviar();
  expect((await listarOfertas(PARCEIRO))[0]!.fim).toEqual(new Date("2100-01-01T02:59:59Z"));
});

it("devolver exige motivo, e o Parceiro corrige e envia de novo", async () => {
  const id = await enviar();
  expect(await devolverOferta(ADMIN, id, 1, "  ")).toBe("sem_motivo");
  expect(await devolverOferta(ADMIN, id, 1, "Explique o que está incluído.")).toBe("devolvida");
  expect(await buscarParaEditar(PARCEIRO, id)).toEqual({
    campos: CAMPOS,
    lojas: [LOJA],
    imagemId: null,
    motivo: "Explique o que está incluído.",
    aprovada: false,
    pendente: false,
  });

  expect(await editarOferta(PARCEIRO, id, { ...CAMPOS, desconto: "25" }, [LOJA])).toEqual({ ok: true });
  expect(await buscarParaEditar(PARCEIRO, id)).toMatchObject({ motivo: null, campos: { desconto: "25" } });
  // Quem ainda está com a primeira versão aberta não aprova a segunda sem ler.
  expect(await aprovarOferta(ADMIN, id, 1)).toBe(false);
  expect(await devolverOferta(ADMIN, id, 1, "Atrasado")).toBe("indisponivel");
  expect(await aprovarOferta(ADMIN, id, 2)).toBe(true);
  expect((await listarOfertas(PARCEIRO))[0]).toMatchObject({ desconto: 25, situacao: "publicada", motivo: null });
});

it("não aprova promoção que venceu enquanto esperava", async () => {
  const id = await enviar();
  await dono.query("UPDATE oferta SET inicio = now() - interval '2 days', fim = now() - interval '1 day'");
  expect(await aprovarOferta(ADMIN, id, 1)).toBe(false);
});

it("pausar esconde na hora e impede cupom; retomar devolve", async () => {
  const id = await publicar();
  expect(await pausarOferta(PARCEIRO, id)).toBe(true);
  expect(await pausarOferta(PARCEIRO, id)).toBe(false);
  expect(await catalogo()).toEqual([]);
  await expect(gerarCupom(id)).rejects.toThrow("oferta_indisponivel");
  expect(await retomarOferta(PARCEIRO, id)).toBe(true);
  expect(await catalogo()).toEqual(NA_TELA);
  expect((await acoes()).map(({ acao }) => acao)).toEqual([
    "oferta.em_analise",
    "oferta.publicada",
    "oferta.pausada",
    "oferta.publicada",
  ]);
});

it("o Parceiro não vê nem altera promoção de outra marca, nem usa loja alheia", async () => {
  const id = await publicar();
  expect(await listarOfertas(OUTRO)).toEqual([]);
  expect(await pausarOferta(OUTRO, id)).toBe(false);
  expect(await enviarOferta(PARCEIRO, CAMPOS, [LOJA, LOJA_ALHEIA])).toEqual({ ok: false, erros: { lojas: "invalido" } });
  await dono.query("UPDATE oferta SET situacao = 'devolvida', motivo_devolucao = 'x'");
  expect(await buscarParaEditar(OUTRO, id)).toBeNull();
  expect(await editarOferta(OUTRO, id, CAMPOS, [LOJA_ALHEIA])).toEqual({ ok: false, indisponivel: true });

  const direto = await comContexto(OUTRO, (banco) => banco.query("UPDATE oferta SET situacao = 'em_analise', motivo_devolucao = NULL"));
  expect(direto.rowCount).toBe(0);
});

it("o banco impede o Parceiro de aprovar a própria promoção ou mudar a que já foi aprovada", async () => {
  const id = await enviar();
  const direto = (sql: string) => comContexto(PARCEIRO, (banco) => banco.query(sql));
  const negado = { code: "42501" };
  await expect(direto("UPDATE oferta SET situacao = 'publicada'")).rejects.toMatchObject(negado);
  await expect(
    direto(`INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao)
            VALUES (ctx_marca(), 'x', 'casa', 5, now(), now() + interval '1 day', 1, 1, 'publicada')`),
  ).rejects.toMatchObject(negado);

  await aprovarOferta(ADMIN, id, 1);
  await expect(direto("UPDATE oferta SET desconto_percent = 1")).rejects.toMatchObject(negado);
  await expect(direto("UPDATE oferta SET desconto_percent = 1, situacao = 'pausada'")).rejects.toMatchObject(negado);
  await expect(direto("DELETE FROM oferta")).rejects.toMatchObject(negado);
});

it.each([RH_AURORA, PESSOA_AURORA])("o banco impede $papel de criar ou aprovar promoção", async (contexto) => {
  const id = await enviar();
  await expect(enviarOferta(contexto as unknown as ContextoParceiro, CAMPOS, [LOJA])).resolves.toMatchObject({ ok: false });
  await expect(aprovarOferta(contexto as unknown as ContextoAdmin, id, 1)).rejects.toMatchObject({ code: "42501" });
  await expect(aprovarOferta(contexto as unknown as ContextoAdmin, OFERTA, 1)).rejects.toMatchObject({ code: "42501" });
});

it("o banco não deixa o Parceiro mudar as lojas depois da aprovação", async () => {
  const id = await publicar();
  const mudar = (sql: string) => comContexto(PARCEIRO, (banco) => banco.query(sql, [id]));
  await expect(mudar("DELETE FROM oferta_loja WHERE oferta_id = $1")).rejects.toThrow("mudanca_nao_permitida");
  await expect(
    mudar(`INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) VALUES ($1, '${LOJA}', ctx_marca())`),
  ).rejects.toThrow("mudanca_nao_permitida");
  expect((await dono.query("SELECT 1 FROM oferta_loja WHERE oferta_id = $1", [id])).rowCount).toBe(1);
});

it("caractere nulo no endereço não derruba a consulta", async () => {
  expect(await buscarParaEditar(PARCEIRO, "\0")).toBeNull();
});

describe("mudança em promoção aprovada", () => {
  const LOJA_NOVA = "cccccccc-0000-4000-8000-000000000012";
  const editar = (id: string, campos = DEPOIS, lojas = [LOJA]) => editarOferta(PARCEIRO, id, campos, lojas);
  const comLojaNova = () =>
    dono.query(`INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) VALUES ('${LOJA_NOVA}', '${MARCA}', 'Norte', 'Campinas', 'z')`);
  const usar = async (loja: string) =>
    (await dono.query("SELECT usar_cupom((SELECT codigo FROM cupom), $1, 10000) AS economia", [loja])).rows[0].economia;

  it("a versão atual fica no ar até a equipe aprovar, e o id não muda", async () => {
    const id = await publicar();
    expect(await editar(id)).toEqual({ ok: true });
    expect(await catalogo()).toEqual(NA_TELA);
    const minhas = await listarOfertas(PARCEIRO);
    expect(minhas).toHaveLength(1);
    expect(minhas[0]).toMatchObject({ id, desconto: 20, situacao: "publicada", edicao: { situacao: "em_analise", motivo: null } });

    const [pedido] = await listarEmAnalise(ADMIN);
    expect(pedido).toMatchObject({ titulo: DEPOIS.titulo, desconto: 30, antes: { titulo: CAMPOS.titulo, desconto: 20 } });
    expect(listarMudancas(pedido!.antes!, pedido!)).toEqual([
      { nome: "Nome", antes: CAMPOS.titulo },
      { nome: "Vantagem", antes: "20% de desconto" },
    ]);
    expect(await aprovarOferta(ADMIN, pedido!.id, pedido!.envio)).toBe(true);
    expect(await catalogo()).toEqual([{ titulo: DEPOIS.titulo }]);
    expect(await listarOfertas(PARCEIRO)).toMatchObject([{ id, desconto: 30, situacao: "publicada", edicao: null }]);
    expect(await listarEmAnalise(ADMIN)).toEqual([]);
    const { rows } = await dono.query("SELECT acao FROM registro_auditoria WHERE alvo_id = $1 ORDER BY id", [id]);
    expect(rows.map(({ acao }) => acao)).toEqual(["oferta.em_analise", "oferta.publicada", "oferta.em_analise", "oferta.alterada"]);
  });

  it("cupom já gerado mantém o desconto e a loja de antes; o novo segue a mudança", async () => {
    const id = await publicar();
    await comLojaNova();
    await gerarCupom(id);
    await editar(id, DEPOIS, [LOJA_NOVA]);
    const [pedido] = await listarEmAnalise(ADMIN);
    await aprovarOferta(ADMIN, pedido!.id, 1);
    expect((await listarOfertas(PARCEIRO))[0]!.lojas).toEqual(["Norte, Campinas"]);
    expect(await listarCupons(PESSOA)).toMatchObject([{ desconto: 20, lojas: ["Norte, Campinas", "Centro, São Paulo"] }]);
    expect(await usar(LOJA)).toBe(2000);

    await dono.query("DELETE FROM cupom");
    await gerarCupom(id);
    await expect(usar(LOJA)).rejects.toThrow("loja_nao_participa");
    expect(await usar(LOJA_NOVA)).toBe(3000);
  });

  it("editar de novo troca o mesmo pedido, e quem leu o anterior não aprova", async () => {
    const id = await publicar();
    await editar(id);
    const [primeiro] = await listarEmAnalise(ADMIN);
    await editar(id, { ...DEPOIS, desconto: "35" });
    const fila = await listarEmAnalise(ADMIN);
    expect(fila).toMatchObject([{ id: primeiro!.id, envio: 2, desconto: 35 }]);
    expect(await aprovarOferta(ADMIN, primeiro!.id, 1)).toBe(false);
    expect(await aprovarOferta(ADMIN, primeiro!.id, 2)).toBe(true);
    expect(await aprovarOferta(ADMIN, primeiro!.id, 2)).toBe(false);
  });

  it("a equipe devolve a mudança, e o Parceiro corrige ou desiste sem tirar a promoção do ar", async () => {
    const id = await publicar();
    await editar(id);
    const [pedido] = await listarEmAnalise(ADMIN);
    expect(await devolverOferta(ADMIN, pedido!.id, 1, "Diga os dias.")).toBe("devolvida");
    expect(await catalogo()).toEqual(NA_TELA);
    expect(await listarOfertas(PARCEIRO)).toMatchObject([{ motivo: null, edicao: { situacao: "devolvida", motivo: "Diga os dias." } }]);
    expect(await buscarParaEditar(PARCEIRO, id)).toMatchObject({
      campos: DEPOIS,
      motivo: "Diga os dias.",
      aprovada: true,
      pendente: true,
    });
    expect(await descartarEdicao(OUTRO, id)).toBe(false);
    expect(await descartarEdicao(PARCEIRO, id)).toBe(true);
    expect(await descartarEdicao(PARCEIRO, id)).toBe(false);
    expect(await listarOfertas(PARCEIRO)).toMatchObject([{ desconto: 20, edicao: null }]);
  });

  it("não baixa o total para menos do que já foi gerado, nem troca a forma de uso", async () => {
    const id = await publicar();
    await dono.query("UPDATE oferta SET emitidos = 30");
    expect(await editar(id, { ...DEPOIS, limiteTotal: "29" })).toEqual({ ok: false, erros: { limiteTotal: "abaixo_dos_gerados" } });
    expect(await editar(id, { ...DEPOIS, forma: "codigo", codigoPromocional: "VANTAE" })).toEqual({ ok: false, erros: { forma: "invalido" } });
    expect(await editar(id, { ...DEPOIS, limiteTotal: "31" })).toEqual({ ok: true });
    // Mais gente pegou enquanto a equipe lia: o total sobe até o que já foi gerado.
    await dono.query("UPDATE oferta SET emitidos = 40 WHERE id = $1", [id]);
    const [pedido] = await listarEmAnalise(ADMIN);
    expect(await aprovarOferta(ADMIN, pedido!.id, 1)).toBe(true);
    expect((await listarOfertas(PARCEIRO))[0]!.limiteTotal).toBe(40);
  });

  it("promoção pausada continua pausada; vencida volta com a nova validade; encerrada não se edita", async () => {
    const id = await publicar();
    await pausarOferta(PARCEIRO, id);
    await editar(id);
    await aprovarOferta(ADMIN, (await listarEmAnalise(ADMIN))[0]!.id, 1);
    expect((await listarOfertas(PARCEIRO))[0]).toMatchObject({ desconto: 30, situacao: "pausada" });

    await retomarOferta(PARCEIRO, id);
    await dono.query("UPDATE oferta SET inicio = now() - interval '2 days', fim = now() - interval '1 day'");
    expect(await catalogoValido()).toBe(0);
    await editar(id, CAMPOS);
    await aprovarOferta(ADMIN, (await listarEmAnalise(ADMIN))[0]!.id, 1);
    expect(await catalogoValido()).toBe(1);

    await editar(id);
    const [pedido] = await listarEmAnalise(ADMIN);
    await dono.query("UPDATE oferta SET situacao = 'encerrada' WHERE id = $1", [id]);
    expect(await listarEmAnalise(ADMIN)).toEqual([]);
    expect(await aprovarOferta(ADMIN, pedido!.id, 1)).toBe(false);
    expect(await editar(id)).toEqual({ ok: false, indisponivel: true });
    expect(await buscarParaEditar(PARCEIRO, id)).toBeNull();
  });

  it("duas edições simultâneas deixam um pedido só", async () => {
    const id = await publicar();
    await Promise.all([editar(id), editar(id), editar(id), editar(id)]);
    expect(await listarEmAnalise(ADMIN)).toHaveLength(1);
  });

  it("o banco não deixa o Parceiro aplicar a própria mudança", async () => {
    const id = await publicar();
    await editar(id);
    const direto = (sql: string) => comContexto(PARCEIRO, (banco) => banco.query(sql));
    await expect(direto("SELECT aplicar_edicao(id, envio) FROM oferta")).rejects.toMatchObject({ code: "42501" });
    await expect(direto("UPDATE oferta SET situacao = 'publicada' WHERE edicao_de IS NOT NULL")).rejects.toMatchObject({ code: "42501" });
    // Mudar o que está em análise sem um novo envio enganaria quem já leu.
    await expect(direto("UPDATE oferta SET desconto_percent = 99 WHERE edicao_de IS NOT NULL")).rejects.toMatchObject({ code: "42501" });
  });
});

const catalogoValido = async () => (await buscarOfertas(PESSOA_AURORA, {})).total;

describe("código promocional da marca", () => {
  const DO_CODIGO = { ...CAMPOS, forma: "codigo", codigoPromocional: "JANTAR20" };

  it("a pessoa pega uma vez, vê enquanto a promoção durar, e o caixa do clube não aceita", async () => {
    await enviarOferta(PARCEIRO, DO_CODIGO, [LOJA]);
    const id = (await listarOfertas(PARCEIRO))[0]!.id;
    await aprovarOferta(ADMIN, id, 1);
    expect(JSON.stringify(await buscarCondicoes(PESSOA_AURORA, id))).not.toContain("JANTAR20");
    await gerarCupom(id);
    await gerarCupom(id);
    expect(await listarCupons(PESSOA)).toMatchObject([{ forma: "codigo", codigo: "JANTAR20", expiraEm: new Date("2100-01-01T02:59:59Z") }]);
    expect((await dono.query("SELECT count(*)::int AS n FROM cupom")).rows[0].n).toBe(1);
    await expect(dono.query("SELECT usar_cupom((SELECT codigo FROM cupom), $1, 100)", [LOJA])).rejects.toThrow();

    // Se a marca corrige o código, quem já pegou vê o certo.
    await editarOferta(PARCEIRO, id, { ...DO_CODIGO, codigoPromocional: "JANTAR-20" }, [LOJA]);
    await aprovarOferta(ADMIN, (await listarEmAnalise(ADMIN))[0]!.id, 1);
    expect((await listarCupons(PESSOA))[0]!.codigo).toBe("JANTAR-20");
  });
});

describe("imagem", () => {
  const jpeg = (fim: number) => Buffer.from([0xff, 0xd8, 0xff, fim]);
  const imagens = async () => (await dono.query("SELECT jpeg FROM imagem_da_oferta")).rows.map(({ jpeg: dados }) => dados.at(-1));

  it("recusa outro formato e arquivo grande demais", async () => {
    const erro = { ok: false, erros: { imagem: "invalido" } };
    expect(await enviarOferta(PARCEIRO, CAMPOS, [LOJA], Buffer.from("<svg onload=alert(1)>"))).toEqual(erro);
    expect(await enviarOferta(PARCEIRO, CAMPOS, [LOJA], Buffer.concat([jpeg(1), Buffer.alloc(300_000)]))).toEqual(erro);
  });

  it("a nova só aparece depois da aprovação, e a antiga é apagada", async () => {
    await enviarOferta(PARCEIRO, CAMPOS, [LOJA], jpeg(1));
    const id = (await listarOfertas(PARCEIRO))[0]!.id;
    await aprovarOferta(ADMIN, id, 1);
    const naTela = async () => (await comContexto(PESSOA_AURORA, (banco) => banco.query("SELECT jpeg FROM imagem_da_oferta"))).rows;
    expect(await naTela()).toEqual([{ jpeg: jpeg(1) }]);

    await editarOferta(PARCEIRO, id, DEPOIS, [LOJA], jpeg(2));
    await editarOferta(PARCEIRO, id, DEPOIS, [LOJA]); // sem escolher outra, fica a que já estava no pedido
    expect((await imagens()).sort()).toEqual([1, 2]);
    expect(await naTela()).toEqual([{ jpeg: jpeg(1) }]);
    await aprovarOferta(ADMIN, (await listarEmAnalise(ADMIN))[0]!.id, 2);
    expect(await imagens()).toEqual([2]);
    expect(await naTela()).toEqual([{ jpeg: jpeg(2) }]);

    await editarOferta(PARCEIRO, id, DEPOIS, [LOJA], "apagar");
    await aprovarOferta(ADMIN, (await listarEmAnalise(ADMIN))[0]!.id, 1);
    expect(await imagens()).toEqual([]);
  });

  it("a de outra marca não aparece para o Parceiro", async () => {
    await enviarOferta(PARCEIRO, CAMPOS, [LOJA], jpeg(1));
    expect((await comContexto(OUTRO, (banco) => banco.query("SELECT 1 FROM imagem_da_oferta"))).rowCount).toBe(0);
  });
});

describe("página pública", () => {
  it("quem não entrou só vê a promoção que o Parceiro abriu, e só depois de aprovada", async () => {
    const fechada = await publicar();
    await enviarOferta(PARCEIRO, { ...CAMPOS, titulo: "Aberta", publica: "sim", forma: "codigo", codigoPromocional: "SEGREDO" }, [LOJA]);
    const aberta = (await listarOfertas(PARCEIRO)).find(({ titulo }) => titulo === "Aberta")!.id;
    expect(await buscarPublica(aberta)).toBeNull();
    await aprovarOferta(ADMIN, aberta, 1);
    expect(await buscarPublica(aberta)).toMatchObject({ titulo: "Aberta", cidades: ["São Paulo"] });
    expect(JSON.stringify(await buscarPublica(aberta))).not.toContain("SEGREDO");
    expect(await buscarPublica(fechada)).toBeNull();
    expect(await listarPublicas()).toEqual([{ id: aberta, titulo: "Aberta" }]);

    // O banco também impede, sem depender da consulta.
    const visitante = (sql: string) => comContexto(VISITANTE, (banco) => banco.query(sql));
    expect((await visitante("SELECT id FROM oferta")).rows).toEqual([{ id: aberta }]);
    for (const tabela of ["empresa", "usuario", "colaborador", "cupom"]) {
      expect((await visitante(`SELECT 1 FROM ${tabela}`)).rowCount, tabela).toBe(0);
    }
    await pausarOferta(PARCEIRO, aberta);
    expect(await buscarPublica(aberta)).toBeNull();
  });
});

describe("tipos de oferta", () => {
  it.each([
    [{ tipo: "valor", desconto: "", descontoEmReais: "20,50" }, { descontoCentavos: 2050 }],
    [{ tipo: "leve_pague", desconto: "", leve: "3", pague: "2" }, { leve: 3, pague: 2 }],
    [{ tipo: "brinde", desconto: "", beneficio: "1 café" }, { beneficio: "1 café" }],
    [{ tipo: "frete_gratis", desconto: "" }, {}],
    [{ tipo: "servico", desconto: "", beneficio: "Avaliação física" }, { beneficio: "Avaliação física" }],
  ])("%o vai do Parceiro ao funcionário, e o formulário volta igual", async (mudanca, dados) => {
    const campos = { ...CAMPOS, ...mudanca };
    expect(await enviarOferta(PARCEIRO, campos, [LOJA])).toEqual({ ok: true });
    const { id, envio } = (await listarEmAnalise(ADMIN))[0]!;
    expect((await buscarParaEditar(PARCEIRO, id))!.campos).toMatchObject(mudanca);
    await aprovarOferta(ADMIN, id, envio);
    const esperado = { tipo: mudanca.tipo, desconto: null, ...dados };
    expect((await buscarOfertas(PESSOA, {})).ofertas).toMatchObject([esperado]);
    expect(await buscarCondicoes(PESSOA, id)).toMatchObject(esperado);
    expect((await buscarNoMapa(PESSOA, { perto: ["São Paulo"] }))[0]!.ofertas).toEqual([
      expect.objectContaining({ id, titulo: CAMPOS.titulo, marca: "Mercado Exemplo", ...esperado }),
    ]);
  });

  it("a mudança de tipo aprovada troca todos os dados, e a fila mostra o que era antes", async () => {
    await enviarOferta(PARCEIRO, CAMPOS, [LOJA]);
    const { id, envio } = (await listarEmAnalise(ADMIN))[0]!;
    await aprovarOferta(ADMIN, id, envio);
    await editarOferta(PARCEIRO, id, { ...CAMPOS, tipo: "leve_pague", leve: "2", pague: "1" }, [LOJA]);
    const pedido = (await listarEmAnalise(ADMIN))[0]!;
    expect(listarMudancas(pedido.antes!, pedido)).toEqual([{ nome: "Vantagem", antes: "20% de desconto" }]);
    await aprovarOferta(ADMIN, pedido.id, pedido.envio);
    expect(await listarOfertas(PARCEIRO)).toMatchObject([{ id, tipo: "leve_pague", desconto: null, leve: 2, pague: 1 }]);
  });

  it("ordena as porcentagens, depois os valores em reais e por fim o resto; a busca acha pelo tipo e pelo brinde", async () => {
    for (const mudanca of [
      { titulo: "Entrega", tipo: "frete_gratis" }, { titulo: "R$ 5", tipo: "valor", descontoEmReais: "5" }, { titulo: "10%", desconto: "10" },
      { titulo: "R$ 90", tipo: "valor", descontoEmReais: "90" }, { titulo: "30%", desconto: "30" }, { titulo: "Agrado", tipo: "brinde", beneficio: "Café" },
    ]) await enviarOferta(PARCEIRO, { ...CAMPOS, ...mudanca }, [LOJA]);
    for (const { id, envio } of await listarEmAnalise(ADMIN)) await aprovarOferta(ADMIN, id, envio);
    const titulos = async (filtro: object) => (await buscarOfertas(PESSOA, filtro)).ofertas.map(({ titulo }) => titulo);
    expect((await titulos({ ordem: "maior-desconto" })).slice(0, 4)).toEqual(["30%", "10%", "R$ 90", "R$ 5"]);
    expect((await titulos({ ordem: "menor-desconto" })).slice(0, 4)).toEqual(["10%", "30%", "R$ 5", "R$ 90"]);
    expect(await titulos({ busca: "frete grátis" })).toEqual(["Entrega"]);
    expect(await titulos({ busca: "cafe" })).toEqual(["Agrado"]);
    // Os nomes que a pessoa lê na tela, não os do banco.
    await enviarOferta(PARCEIRO, { ...CAMPOS, titulo: "Professor", tipo: "servico", beneficio: "Avaliação" }, [LOJA]);
    await enviarOferta(PARCEIRO, { ...CAMPOS, titulo: "Em dobro", tipo: "leve_pague", leve: "2", pague: "1" }, [LOJA]);
    for (const { id, envio } of await listarEmAnalise(ADMIN)) await aprovarOferta(ADMIN, id, envio);
    expect(await titulos({ busca: "servico exclusivo" })).toEqual(["Professor"]);
    expect(await titulos({ busca: "leve 2 pague 1" })).toEqual(["Em dobro"]);
  });
});
