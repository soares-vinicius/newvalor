import pg, { type PoolClient } from "pg";
import type { Contexto } from "@/acesso/contexto";

let conexoes: pg.Pool | undefined;

function obterConexoes(): pg.Pool {
  if (!conexoes) {
    const connectionString = process.env.BANCO_URL_APP;
    if (!connectionString) throw new Error("Defina BANCO_URL_APP. Veja o README.");
    conexoes = new pg.Pool({ connectionString, max: Number(process.env.BANCO_CONEXOES ?? 5) });
    // Sem isto, uma conexão ociosa que cai derruba o servidor.
    conexoes.on("error", (erro) => console.error("Conexão ociosa com o banco caiu:", erro.message));
  }
  return conexoes;
}

/**
 * Único caminho da aplicação até o banco. Informa quem pede, só dentro da transação,
 * e o Postgres esconde as linhas de outras empresas.
 */
export async function comContexto<T>(
  contexto: Contexto,
  executar: (banco: PoolClient) => Promise<T>,
): Promise<T> {
  const banco = await obterConexoes().connect();
  let falhaAoDesfazer: Error | undefined;
  try {
    await banco.query("BEGIN");
    await banco.query(
      `SELECT set_config('app.papel', $1, true),
              set_config('app.empresa_id', $2, true),
              set_config('app.colaborador_id', $3, true),
              set_config('app.usuario_id', $4, true)`,
      [
        contexto.papel,
        contexto.empresaId,
        contexto.papel === "colaborador" ? contexto.colaboradorId : "",
        contexto.usuarioId,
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
  await conexoes?.end();
  conexoes = undefined;
}
