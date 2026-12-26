import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import type { ContextoAdmin, ContextoParceiro } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { hojeEmSaoPaulo } from "../../src/comum/formatar";
import { aprovarOferta, devolverOferta, listarEmAnalise } from "../../src/ofertas/aprovacao";
import {
  buscarDevolvida,
  enviarOferta,
  listarOfertas,
  pausarOferta,
  reenviarOferta,
  retomarOferta,
} from "../../src/ofertas/ofertas";
import { ADMIN, apagarDados, criarDados, MARCA, OFERTA, PARCEIRO, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const LOJA = "cccccccc-0000-4000-8000-000000000002";
const LOJA_ALHEIA = "cccccccc-0000-4000-8000-000000000008";
const OUTRO: ContextoParceiro = {
  papel: "parceiro",
  usuarioId: "cccccccc-0000-4000-8000-000000000007",
  marcaId: "cccccccc-0000-4000-8000-000000000009",
};
const CAMPOS = {
  titulo: "20% no jantar",
  categoria: "alimentacao",
  desconto: "20",
  validade: "2099-12-31",
  limiteTotal: "50",
  limitePorPessoa: "2",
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
  await dono.query(`DELETE FROM cupom; DELETE FROM oferta;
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
  const vazio = { titulo: "", categoria: "", desconto: "", validade: "", limiteTotal: "", limitePorPessoa: "" };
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
  expect(await buscarDevolvida(PARCEIRO, id)).toEqual({ campos: CAMPOS, lojas: [LOJA], motivo: "Explique o que está incluído." });

  expect(await reenviarOferta(PARCEIRO, id, { ...CAMPOS, desconto: "25" }, [LOJA])).toEqual({ ok: true });
  expect(await buscarDevolvida(PARCEIRO, id)).toBeNull();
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
  expect(await buscarDevolvida(OUTRO, id)).toBeNull();
  expect(await reenviarOferta(OUTRO, id, CAMPOS, [LOJA_ALHEIA])).toEqual({ ok: false, indisponivel: true });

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
  expect(await reenviarOferta(PARCEIRO, id, CAMPOS, [LOJA])).toEqual({ ok: false, indisponivel: true });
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
  expect(await buscarDevolvida(PARCEIRO, "\0")).toBeNull();
});
