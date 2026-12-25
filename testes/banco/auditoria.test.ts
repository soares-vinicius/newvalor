import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, inject, it } from "vitest";
import { registrarImportacao } from "../../src/auditoria/registrar";
import { comContexto, encerrarBanco } from "../../src/banco/conexao";
import { apagarDados, AURORA, criarDados, MARCA, OFERTA, PESSOA_AURORA, RH_AURORA } from "./dados";

const LOJA = "cccccccc-0000-4000-8000-000000000002";
const ADMIN = "eeeeeeee-0000-4000-8000-000000000001";
const dono = new pg.Client({ connectionString: inject("urlDono") });

beforeAll(async () => {
  process.env.BANCO_URL_APP = inject("urlApp");
  await dono.connect();
});

beforeEach(async () => {
  await apagarDados(dono);
  await criarDados(dono);
  await dono.query(`
    INSERT INTO loja (id, marca_id, nome, cidade, codigo_hash) VALUES ('${LOJA}', '${MARCA}', 'Centro', 'Cidade Exemplo', 'x');
    INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) VALUES ('${OFERTA}', '${LOJA}', '${MARCA}');
    TRUNCATE registro_auditoria;`);
});

afterAll(async () => {
  await encerrarBanco();
  await apagarDados(dono);
  await dono.end();
});

const registros = async () =>
  (await dono.query("SELECT empresa_id, ator, acao, alvo_id, quantidade FROM registro_auditoria ORDER BY id")).rows;

/** A loja e o administrador ainda não têm conexão própria na aplicação. */
async function comoPapel(papel: "loja" | "admin", sql: string) {
  const conexao = new pg.Client({ connectionString: inject(papel === "loja" ? "urlLoja" : "urlAdmin") });
  await conexao.connect();
  try {
    if (papel === "admin") {
      await conexao.query("SELECT set_config('app.papel', 'admin', false), set_config('app.usuario_id', $1, false)", [ADMIN]);
    }
    await conexao.query(sql);
  } finally {
    await conexao.end();
  }
}

it("importação: quem fez e quantas pessoas, sem dados de ninguém", async () => {
  await comContexto(RH_AURORA, (banco) => registrarImportacao(banco, 120));
  expect(await registros()).toEqual([
    { empresa_id: AURORA.empresa, ator: `rh:${AURORA.rh}`, acao: "colaborador.importacao", alvo_id: null, quantidade: 120 },
  ]);
});

it("bloqueio: qual pessoa do RH desligou quem", async () => {
  await comContexto(RH_AURORA, (banco) =>
    banco.query("UPDATE colaborador SET situacao = 'desligado' WHERE id = $1", [AURORA.colaborador]),
  );
  expect(await registros()).toEqual([
    expect.objectContaining({ ator: `rh:${AURORA.rh}`, acao: "colaborador.desligado", alvo_id: AURORA.colaborador }),
  ]);
});

it("oferta: publicar e encerrar ficam registrados; editar o título, não", async () => {
  const mudar = (campos: string) => comoPapel("admin", `UPDATE oferta SET ${campos} WHERE id = '${OFERTA}'`);
  await mudar("situacao = 'encerrada'");
  await mudar("titulo = 'Outro título'");
  await mudar("situacao = 'publicada'");
  expect(await registros()).toEqual([
    expect.objectContaining({ ator: `admin:${ADMIN}`, acao: "oferta.encerrada", alvo_id: OFERTA }),
    expect.objectContaining({ ator: `admin:${ADMIN}`, acao: "oferta.publicada", alvo_id: OFERTA }),
  ]);
});

it("cupom: geração pela pessoa e uso pela loja", async () => {
  await dono.query("DELETE FROM cupom");
  const { rows } = await comContexto(PESSOA_AURORA, (banco) =>
    banco.query<{ id: string; codigo: string }>("SELECT id, codigo FROM gerar_cupom($1)", [OFERTA]),
  );
  const cupom = rows[0]!;
  await comoPapel("loja", `SELECT usar_cupom('${cupom.codigo}', '${LOJA}', 10000)`);
  expect(await registros()).toEqual([
    expect.objectContaining({ ator: `colaborador:${AURORA.colaborador}`, acao: "cupom.gerado", alvo_id: cupom.id }),
    expect.objectContaining({ ator: `loja:${LOJA}`, acao: "cupom.usado", alvo_id: cupom.id }),
  ]);
});

it("se a ação falha, o registro some junto", async () => {
  await expect(
    comContexto(RH_AURORA, async (banco) => {
      await registrarImportacao(banco, 3);
      throw new Error("falha de teste");
    }),
  ).rejects.toThrow("falha de teste");
  expect(await registros()).toEqual([]);
});

it.each(["pessoa@aurora.example", "rh:pessoa@aurora.example", "rh:00000000000", "rh:"])(
  "o banco recusa %s como autor",
  async (ator) => {
    const gravar = dono.query("INSERT INTO registro_auditoria (ator, acao) VALUES ($1, 'cupom.usado')", [ator]);
    await expect(gravar).rejects.toMatchObject({ code: "23514" });
  },
);

it("o banco recusa ação fora da lista, onde alguém poderia escrever um CPF", async () => {
  const gravar = dono.query("INSERT INTO registro_auditoria (ator, acao) VALUES ('sistema', 'importou 000.000.000-00')");
  await expect(gravar).rejects.toMatchObject({ code: "23514" });
});

it("a tabela não tem coluna de texto livre", async () => {
  const { rows } = await dono.query(`
    SELECT column_name FROM information_schema.columns
     WHERE table_name = 'registro_auditoria' AND data_type NOT IN ('bigint', 'integer', 'uuid', 'timestamp with time zone')
     ORDER BY 1`);
  expect(rows.map(({ column_name }) => column_name)).toEqual(["acao", "ator"]); // as duas têm formato fixo
});

it("ninguém da aplicação apaga ou altera um registro, e o RH não lê", async () => {
  const { rows } = await dono.query(`
    SELECT grantee, privilege_type FROM information_schema.role_table_grants
     WHERE table_name = 'registro_auditoria' AND grantee LIKE 'vantae\\_%' AND grantee <> current_user ORDER BY 1, 2`);
  expect(rows).toEqual([
    { grantee: "vantae_admin", privilege_type: "INSERT" },
    { grantee: "vantae_admin", privilege_type: "SELECT" },
    { grantee: "vantae_app", privilege_type: "INSERT" },
    { grantee: "vantae_loja", privilege_type: "INSERT" },
  ]);
});
