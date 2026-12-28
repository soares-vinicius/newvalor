import pg, { type PoolClient } from "pg";
import type { Contexto, ContextoDaFolha, Papel, Visitante } from "@/acesso/contexto";
import { variavel } from "@/config/ambiente";

const conexoes = new Map<string, pg.Pool>();

type Conectado = Contexto | ContextoDaFolha | Visitante;

const VARIAVEIS: Record<Papel | "folha" | "visitante", string> = {
  visitante: "BANCO_URL_APP",
  rh: "BANCO_URL_APP",
  folha: "BANCO_URL_APP",
  colaborador: "BANCO_URL_APP",
  admin: "BANCO_URL_ADMIN",
  parceiro: "BANCO_URL_PARCEIRO",
};

/** Empresas, Parceiros e administração entram no banco com papéis diferentes. */
function obterConexoes(papel: Conectado["papel"]): pg.Pool {
  const nome = VARIAVEIS[papel];
  let grupo = conexoes.get(nome);
  if (!grupo) {
    grupo = new pg.Pool({ connectionString: variavel(nome), max: Number(process.env.BANCO_CONEXOES ?? 5) });
    // Sem isto, uma conexão ociosa que cai derruba o servidor.
    grupo.on("error", (erro) => console.error("Conexão ociosa com o banco caiu:", erro.message));
    conexoes.set(nome, grupo);
  }
  return grupo;
}

/**
 * Único caminho da aplicação até o banco. Informa quem pede, só dentro da transação,
 * e o Postgres esconde as linhas de outras empresas e de outras marcas.
 */
export async function comContexto<T>(
  contexto: Conectado,
  executar: (banco: PoolClient) => Promise<T>,
): Promise<T> {
  const banco = await obterConexoes(contexto.papel).connect();
  let falhaAoDesfazer: Error | undefined;
  try {
    await banco.query("BEGIN");
    await banco.query(
      `SELECT set_config('app.papel', $1, true),
              set_config('app.empresa_id', $2, true),
              set_config('app.colaborador_id', $3, true),
              set_config('app.usuario_id', $4, true),
              set_config('app.marca_id', $5, true)`,
      [
        contexto.papel,
        "empresaId" in contexto ? contexto.empresaId : "",
        contexto.papel === "colaborador" ? contexto.colaboradorId : "",
        "usuarioId" in contexto ? contexto.usuarioId : "",
        contexto.papel === "parceiro" ? contexto.marcaId : "",
      ],
    );
    const resultado = await executar(banco);
    await banco.query("COMMIT");
    return resultado;
  } catch (erro) {
    await banco.query("ROLLBACK").catch((falha: Error) => (falhaAoDesfazer = falha));
    throw erro;
  } finally {
    // Conexão que não conseguiu desfazer é descartada, para não vazar contexto.
    banco.release(falhaAoDesfazer);
  }
}

export async function encerrarBanco(): Promise<void> {
  await Promise.all([...conexoes.values()].map((grupo) => grupo.end()));
  conexoes.clear();
}
