import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it, vi } from "vitest";
import type { Contexto } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { encerrarEntrada } from "../../src/entrada/autenticacao";
import { confirmarTroca, pedirTroca } from "../../src/perfil/email";
import { apagarCpf, apagarFoto, buscarPerfil, guardarCpf, guardarFoto, MAIOR_FOTO, salvarPerfil } from "../../src/perfil/perfil";
import type { DadosDoPerfil } from "../../src/perfil/validar";
import { cpfDeTeste } from "../apoio/cpf";
import { ADMIN, apagarDados, AURORA, BRISA, criarDados, PARCEIRO, PESSOA_AURORA, RH_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
let pasta: string;

beforeAll(async () => {
  pasta = await mkdtemp(path.join(tmpdir(), "emails-"));
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.BANCO_URL_ADMIN = inject("urlAdmin");
  process.env.BANCO_URL_PARCEIRO = inject("urlParceiro");
  process.env.BANCO_URL_ENTRADA = inject("urlEntrada");
  process.env.SITE_URL = "http://localhost:3000";
  process.env.ENTRADA_SEGREDO = "segredo-usado-somente-nos-testes-0000";
  process.env.CPF_SEGREDO = "segredo-usado-somente-nos-testes-1111";
  process.env.EMAIL_PASTA_LOCAL = pasta;
  await dono.connect();
});
beforeEach(async () => {
  vi.unstubAllEnvs();
  await rm(path.join(pasta, "caixa.jsonl"), { force: true });
  await dono.query("TRUNCATE tentativa_entrada");
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("INSERT INTO usuario (id, email, papel) VALUES ($1, 'equipe@vantae.example', 'admin')", [ADMIN.usuarioId]);
  await dono.query("UPDATE marca SET cnpj = 'TESTEMERCADO00' WHERE id = $1", [PARCEIRO.marcaId]);
  await dono.query("INSERT INTO usuario (id, email, papel, marca_id) VALUES ($1, 'parceiro@mercado.example', 'parceiro', $2)", [
    PARCEIRO.usuarioId,
    PARCEIRO.marcaId,
  ]);
});
afterAll(async () => {
  await encerrarBanco();
  await encerrarEntrada();
  await apagarDados(dono);
  await dono.end();
  await rm(pasta, { recursive: true });
});

const VAZIO: DadosDoPerfil = {
  nome: "", telefone: "", cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "",
};
const COMPLETO: DadosDoPerfil = {
  nome: "Ana Exemplo", telefone: "11912345678", cep: "01001000", rua: "Rua Exemplo", numero: "10",
  complemento: "Bloco B", bairro: "Centro", cidade: "São Paulo", uf: "SP",
};
const FOTO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const CPF = cpfDeTeste(123_123_123);

/** Papel, e-mail, empresa ou marca, CNPJ que aparece e se o perfil usa CPF. */
const PERFIS: [Contexto, string, string | null, string | null, boolean][] = [
  [PESSOA_AURORA, "pessoa@aurora.example", "Empresa Aurora", null, true],
  [RH_AURORA, "rh@aurora.example", "Empresa Aurora", "TESTEAURORA000", false],
  [PARCEIRO, "parceiro@mercado.example", "Mercado Exemplo", "TESTEMERCADO00", false],
  [ADMIN, "equipe@vantae.example", null, null, true],
];

it.each(PERFIS)("$papel vê, preenche e apaga só o próprio perfil", async (contexto, email, organizacao, cnpj, comCpf) => {
  const vazio = { dados: VAZIO, email, organizacao, cnpj, finalDoCpf: null, foto: null, conferidoEm: null };
  expect(await buscarPerfil(contexto)).toEqual(vazio);
  expect(await salvarPerfil(contexto, COMPLETO)).toEqual({ ok: true, dados: COMPLETO });
  expect(await guardarCpf(contexto, CPF)).toBe(comCpf);
  expect(await guardarFoto(contexto, FOTO)).toBe(true);
  expect(await buscarPerfil(contexto)).toEqual({ dados: COMPLETO, email, organizacao, cnpj, finalDoCpf: comCpf ? CPF.slice(-2) : null, foto: FOTO, conferidoEm: null });
  expect((await dono.query("SELECT usuario_id FROM perfil")).rows).toEqual([{ usuario_id: contexto.usuarioId }]);
  expect((await dono.query("SELECT id FROM usuario WHERE nome <> ''")).rows).toEqual([{ id: contexto.usuarioId }]);

  await salvarPerfil(contexto, VAZIO);
  await apagarCpf(contexto);
  await apagarFoto(contexto);
  expect(await buscarPerfil(contexto)).toEqual(vazio);
});

it("dado inválido não é gravado e mantém o anterior", async () => {
  await salvarPerfil(PESSOA_AURORA, COMPLETO);
  expect(await salvarPerfil(PESSOA_AURORA, { ...COMPLETO, cidade: "Santos", cep: "1" })).toMatchObject({ ok: false });
  expect(await guardarCpf(PESSOA_AURORA, "111.111.111-11")).toBe(false);
  expect(await guardarFoto(PESSOA_AURORA, Buffer.from("<svg onload=alert(1)>"))).toBe(false);
  expect(await guardarFoto(PESSOA_AURORA, Buffer.concat([FOTO, Buffer.alloc(MAIOR_FOTO)]))).toBe(false);
  expect(await buscarPerfil(PESSOA_AURORA)).toMatchObject({ dados: COMPLETO, finalDoCpf: null, foto: null });
});

it("o banco guarda o CPF cifrado, diferente a cada vez, e ele não abre em outra conta", async () => {
  await guardarCpf(PESSOA_AURORA, CPF);
  const guardado = async () => (await dono.query("SELECT cpf_cifrado AS c, perfil::text AS linha FROM perfil")).rows[0];
  const primeiro = await guardado();
  expect(primeiro.linha).not.toContain(CPF);
  expect(primeiro.linha).not.toContain(Buffer.from(CPF).toString("hex"));
  await guardarCpf(PESSOA_AURORA, CPF);
  expect((await guardado()).c).not.toEqual(primeiro.c);

  await dono.query("UPDATE perfil SET usuario_id = $1", [ADMIN.usuarioId]);
  expect((await buscarPerfil(ADMIN))?.finalDoCpf).toBeNull();
});

it("desligar apaga o que a pessoa escreveu, e só o dela", async () => {
  await salvarPerfil(PESSOA_AURORA, COMPLETO);
  await guardarFoto(RH_AURORA, FOTO);
  await comContexto(RH_AURORA, (banco) =>
    banco.query("UPDATE colaborador SET situacao = 'desligado' WHERE id = $1", [AURORA.colaborador]),
  );
  expect((await dono.query("SELECT usuario_id FROM perfil")).rows).toEqual([{ usuario_id: AURORA.rh }]);
  expect((await dono.query("SELECT 1 FROM usuario WHERE nome <> ''")).rowCount).toBe(0);
});

it.each([RH_AURORA, PARCEIRO])("o banco também recusa CPF no perfil de $papel", async (contexto) => {
  await comContexto(contexto, (banco) => banco.query("SELECT guardar_meu_cpf($1)", [Buffer.alloc(39)]));
  expect((await dono.query("SELECT 1 FROM perfil WHERE cpf_cifrado IS NOT NULL")).rowCount).toBe(0);
});

describe("ninguém lê nem muda o perfil de outra pessoa", () => {
  it.each(PERFIS)("$papel não alcança as tabelas do perfil nem o nome", async (contexto) => {
    for (const consulta of [
      "SELECT 1 FROM perfil",
      "SELECT 1 FROM troca_do_proprio_email",
      "SELECT nome FROM usuario",
      "DELETE FROM perfil",
      "SELECT ctx_usuario()",
    ]) {
      await expect(comContexto(contexto, (banco) => banco.query(consulta)), consulta).rejects.toMatchObject({ code: "42501" });
    }
  });

  it("o RH não descobre quem mexeu na conta", async () => {
    await expect(comContexto(RH_AURORA, (banco) => banco.query("SELECT atualizado_em FROM usuario"))).rejects.toMatchObject({
      code: "42501",
    });
  });

  it("sem contexto, ou com o papel trocado, não há perfil nem mudança", async () => {
    const app = new pg.Client({ connectionString: inject("urlApp") });
    await app.connect();
    expect((await app.query("SELECT * FROM meu_perfil()")).rows).toEqual([]);
    await app.query("SELECT salvar_meu_perfil('X', '', '', '', '', '', '', '', '')");
    await app.query("SELECT guardar_minha_foto($1)", [FOTO]);
    await app.end();
    expect(await buscarPerfil({ ...RH_AURORA, usuarioId: AURORA.colaborador })).toBeNull();
    expect((await dono.query("SELECT 1 FROM perfil")).rowCount).toBe(0);
  });
});

describe("troca do próprio e-mail", () => {
  const novo = "novo@aurora.example";
  async function codigos(atual = "pessoa@aurora.example", para = novo) {
    const caixa = (await readFile(path.join(pasta, "caixa.jsonl"), "utf8")).trim().split("\n");
    const de = (quem: string) =>
      caixa.map((linha) => JSON.parse(linha)).filter((m) => m.para === quem).at(-1).assunto.match(/\d{6}/)[0] as string;
    return { email: para, doAtual: de(atual), doNovo: de(para) };
  }
  const outro = (codigo: string) => (codigo === "000000" ? "111111" : "000000");
  const emails = async () =>
    (await dono.query("SELECT u.email AS acesso, c.email FROM usuario u JOIN colaborador c ON c.usuario_id = u.id WHERE u.id = $1", [AURORA.colaborador])).rows[0];

  it("com os dois códigos, troca, derruba as sessões e fica na auditoria sem o endereço", async () => {
    await dono.query("INSERT INTO sessao (usuario_id, token, expira_em) VALUES ($1, 't', now() + interval '1 day')", [AURORA.colaborador]);
    expect(await pedirTroca(PESSOA_AURORA, " NOVO@aurora.example ")).toBe("enviado");
    expect(await emails()).toEqual({ acesso: "pessoa@aurora.example", email: "pessoa@aurora.example" });
    const certos = await codigos();
    expect(await confirmarTroca(PESSOA_AURORA, certos)).toBe("trocado");
    expect(await emails()).toEqual({ acesso: novo, email: novo });
    expect((await dono.query("SELECT 1 FROM sessao WHERE usuario_id = $1", [AURORA.colaborador])).rowCount).toBe(0);
    expect((await dono.query("SELECT 1 FROM troca_de_email WHERE colaborador_id = $1", [AURORA.colaborador])).rowCount).toBe(0);
    expect((await dono.query("SELECT ator, alvo_id FROM registro_auditoria WHERE acao = 'colaborador.email_trocado'")).rows).toEqual([
      { ator: `colaborador:${AURORA.colaborador}`, alvo_id: AURORA.colaborador },
    ]);
    expect(await confirmarTroca(PESSOA_AURORA, certos)).toBe("codigo_invalido");
  });

  it.each([RH_AURORA, PARCEIRO, ADMIN])("$papel também troca", async (contexto) => {
    const atual = (await buscarPerfil(contexto))!.email;
    await pedirTroca(contexto, novo);
    expect(await confirmarTroca(contexto, await codigos(atual))).toBe("trocado");
    expect((await buscarPerfil(contexto))!.email).toBe(novo);
  });

  it("um código só não basta, e 5 erros exigem um pedido novo", async () => {
    await pedirTroca(PESSOA_AURORA, novo);
    const certos = await codigos();
    expect(await confirmarTroca(PESSOA_AURORA, { ...certos, doAtual: outro(certos.doAtual) })).toBe("codigo_invalido");
    for (let i = 0; i < 4; i++) {
      expect(await confirmarTroca(PESSOA_AURORA, { ...certos, doNovo: outro(certos.doNovo) })).toBe("codigo_invalido");
    }
    expect(await confirmarTroca(PESSOA_AURORA, certos)).toBe("codigo_invalido");
    await pedirTroca(PESSOA_AURORA, novo);
    expect(await confirmarTroca(PESSOA_AURORA, await codigos())).toBe("trocado");
  });

  it("os códigos vencem e não servem para outro e-mail nem para outra pessoa", async () => {
    await pedirTroca(PESSOA_AURORA, novo);
    const certos = await codigos();
    expect(await confirmarTroca(PESSOA_AURORA, { ...certos, email: "terceiro@aurora.example" })).toBe("codigo_invalido");
    expect(await confirmarTroca(RH_AURORA, certos)).toBe("codigo_invalido");
    await dono.query("UPDATE troca_do_proprio_email SET expira_em = now()");
    expect(await confirmarTroca(PESSOA_AURORA, certos)).toBe("codigo_invalido");
  });

  it("e-mail de outra conta só é recusado depois dos códigos, e nada muda", async () => {
    expect(await pedirTroca(PESSOA_AURORA, "pessoa@brisa.example")).toBe("enviado");
    expect(await confirmarTroca(PESSOA_AURORA, await codigos(undefined, "pessoa@brisa.example"))).toBe("email_em_uso");
    expect(await emails()).toEqual({ acesso: "pessoa@aurora.example", email: "pessoa@aurora.example" });
    expect((await dono.query("SELECT email FROM usuario WHERE id = $1", [BRISA.colaborador])).rows).toEqual([
      { email: "pessoa@brisa.example" },
    ]);
  });

  it("recusa e-mail inválido, repetido, pedidos demais e a conta da demonstração", async () => {
    expect(await pedirTroca(PESSOA_AURORA, "sem-arroba")).toBe("email_invalido");
    expect(await pedirTroca(PESSOA_AURORA, "pessoa@aurora.example")).toBe("mesmo_email");
    for (let i = 0; i < 5; i++) expect(await pedirTroca(PESSOA_AURORA, novo)).toBe("enviado");
    expect(await pedirTroca(PESSOA_AURORA, novo)).toBe("bloqueado");
    vi.stubEnv("DEMONSTRACAO", "1");
    expect(await pedirTroca(RH_AURORA, novo)).toBe("demonstracao");
  });

  it("quem foi desligado não conclui a troca", async () => {
    await pedirTroca(PESSOA_AURORA, novo);
    await dono.query("UPDATE colaborador SET situacao = 'desligado' WHERE id = $1", [AURORA.colaborador]);
    expect(await confirmarTroca(PESSOA_AURORA, await codigos())).toBe("codigo_invalido");
  });
});
