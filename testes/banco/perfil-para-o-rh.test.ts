import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import type { ContextoRh } from "../../src/acesso/contexto";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { protegerCpf } from "../../src/colaboradores/cpf";
import { desligarColaborador } from "../../src/colaboradores/desligar";
import { listarColaboradores } from "../../src/colaboradores/listar";
import { buscarPerfilDaPessoa, validarPerfilDaPessoa } from "../../src/perfil/para-o-rh";
import { buscarPerfil, guardarCpf, guardarFoto, salvarPerfil } from "../../src/perfil/perfil";
import type { DadosDoPerfil } from "../../src/perfil/validar";
import { VERSAO_DOS_TERMOS } from "../../src/termos/texto";
import { cpfDeTeste } from "../apoio/cpf";
import { apagarDados, AURORA, BRISA, criarDados, PESSOA_AURORA } from "./dados";

const dono = new pg.Client({ connectionString: inject("urlDono") });
const RH: ContextoRh = { papel: "rh", usuarioId: AURORA.rh, empresaId: AURORA.empresa };
const RH_BRISA: ContextoRh = { papel: "rh", usuarioId: BRISA.rh, empresaId: BRISA.empresa };
const DADOS: DadosDoPerfil = {
  nome: "Ana Exemplo", telefone: "11912345678", cep: "01001000", rua: "Rua Exemplo", numero: "10",
  complemento: "", bairro: "Centro", cidade: "São Paulo", uf: "SP",
};
const VAZIO = Object.fromEntries(Object.keys(DADOS).map((campo) => [campo, ""])) as DadosDoPerfil;
const CPF = cpfDeTeste(321_321_321);
const FOTO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  process.env.CPF_SEGREDO = "segredo-usado-somente-nos-testes-1111";
  await dono.connect();
});
beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query("UPDATE colaborador SET termos_versao = $1", [VERSAO_DOS_TERMOS]);
  await dono.query("DELETE FROM registro_auditoria");
});
afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

const ler = (rh = RH) => buscarPerfilDaPessoa(rh, AURORA.colaborador);
const naLista = async (rh = RH) => (await listarColaboradores(rh)).pessoas[0];

it("o RH vê tudo o que a pessoa preencheu e se o CPF é o do cadastro", async () => {
  await salvarPerfil(PESSOA_AURORA, DADOS);
  await guardarCpf(PESSOA_AURORA, CPF);
  await guardarFoto(PESSOA_AURORA, FOTO);
  expect(await ler()).toMatchObject({ dados: DADOS, cpf: CPF, cpfConfere: false, foto: FOTO, conferidoEm: null });
  await dono.query("UPDATE colaborador SET cpf_hmac = $1 WHERE id = $2", [protegerCpf(CPF, AURORA.empresa), AURORA.colaborador]);
  expect((await ler())?.cpfConfere).toBe(true);
  expect(await naLista()).toMatchObject({ nome: DADOS.nome, perfilAConferir: true });
  expect((await listarColaboradores(RH, { busca: "ana ex", situacao: "perfil_a_conferir" })).total).toBe(1);
});

it("não preenchido, não aceito, termos antigos e nunca ativado aparecem iguais", async () => {
  const nada = await naLista();
  expect(await ler()).toBeNull();
  await salvarPerfil(PESSOA_AURORA, VAZIO);
  expect(await ler()).toBeNull();

  await salvarPerfil(PESSOA_AURORA, DADOS);
  for (const mudanca of ["termos_versao = '2026-12-27'", "situacao = 'convidado', termos_versao = NULL, termos_aceitos_em = NULL"]) {
    await dono.query(`UPDATE colaborador SET ${mudanca} WHERE id = $1`, [AURORA.colaborador]);
    expect(await ler()).toBeNull();
    expect(await naLista()).toEqual(nada);
    expect((await listarColaboradores(RH, { busca: "ana ex" })).total).toBe(0);
  }
});

it("outra empresa, o funcionário e quem está sem contexto não leem nem validam", async () => {
  await salvarPerfil(PESSOA_AURORA, DADOS);
  const { lido } = (await ler())!;
  expect(await ler(RH_BRISA)).toBeNull();
  expect(await validarPerfilDaPessoa(RH_BRISA, AURORA.colaborador, lido)).toBe(false);
  const linhas = (contexto: typeof PESSOA_AURORA) =>
    comContexto(contexto, (banco) => banco.query("SELECT 1 FROM perfis_da_empresa($1)", [VERSAO_DOS_TERMOS]));
  expect((await linhas(PESSOA_AURORA)).rowCount).toBe(0);
  const app = new pg.Client({ connectionString: inject("urlApp") });
  await app.connect();
  expect((await app.query("SELECT 1 FROM perfis_da_empresa($1)", [VERSAO_DOS_TERMOS])).rowCount).toBe(0);
  await app.end();
  expect((await ler())?.conferidoEm).toBeNull();
});

it("validar vale para o que o RH leu, aparece para a pessoa e cai quando ela muda algo", async () => {
  await salvarPerfil(PESSOA_AURORA, DADOS);
  const antigo = (await ler())!.lido;
  await salvarPerfil(PESSOA_AURORA, { ...DADOS, cidade: "Santos" });
  expect(await validarPerfilDaPessoa(RH, AURORA.colaborador, antigo)).toBe(false);

  expect(await validarPerfilDaPessoa(RH, AURORA.colaborador, (await ler())!.lido)).toBe(true);
  expect((await ler())?.conferidoEm).toBeInstanceOf(Date);
  expect((await buscarPerfil(PESSOA_AURORA))?.conferidoEm).toBeInstanceOf(Date);
  expect((await naLista())?.perfilAConferir).toBe(false);
  expect((await dono.query("SELECT ator, acao, alvo_id FROM registro_auditoria")).rows).toEqual([
    { ator: `rh:${AURORA.rh}`, acao: "colaborador.perfil_conferido", alvo_id: AURORA.colaborador },
  ]);

  await guardarCpf(PESSOA_AURORA, CPF);
  expect((await ler())?.conferidoEm).toBeNull();
});

it("desligar apaga o perfil também para o RH", async () => {
  await salvarPerfil(PESSOA_AURORA, DADOS);
  await desligarColaborador(RH, AURORA.colaborador);
  expect(await ler()).toBeNull();
  expect(await naLista()).toMatchObject({ nome: "", desligada: true });
});
