import pg from "pg";
import { variavel } from "@/config/ambiente";
import { colunasDaVantagem, type Vantagem } from "@/ofertas/vantagem";
import { chaveDeTentativas, protegerCodigo } from "@/lojas/codigo";

const RECUSAS = ["cupom_usado", "cupom_vencido", "cupom_cancelado", "loja_nao_participa", "cupom_inexistente", "valor_invalido"] as const;
export type RecusaDoCaixa = (typeof RECUSAS)[number] | "loja_desconhecida" | "bloqueado";

export type Validacao =
  /** "economia" é null quando a vantagem não tem valor em reais, como um brinde. */
  | ({ ok: true; titulo: string; compra: number | null; economia: number | null } & Vantagem)
  | { ok: false; motivo: RecusaDoCaixa; usadoEm?: Date };

let conexoes: pg.Pool | undefined;

/** O caixa não tem sessão nem empresa: usa um papel do banco que só lê ofertas e muda a situação do cupom. */
function conexoesDaLoja(): pg.Pool {
  if (!conexoes) {
    conexoes = new pg.Pool({ connectionString: variavel("BANCO_URL_LOJA"), max: Number(process.env.BANCO_CONEXOES ?? 5) });
    conexoes.on("error", (erro) => console.error("Conexão ociosa com o banco caiu:", erro.message));
  }
  return conexoes;
}

export async function encerrarCaixa(): Promise<void> {
  await conexoes?.end();
  conexoes = undefined;
}

/** O código só tem 0 a 9 e A a F, então O, I e L digitados por engano têm correção certa. */
export function limparCodigoDoCupom(codigo: string): string {
  return codigo.toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[^A-Z0-9]/g, "");
}

/**
 * "compra" só é obrigatória quando o desconto depende dela. Sem ela, o cupom continua valendo e o motivo é "valor_invalido".
 * Quem decide é usar_cupom, no banco, com um só UPDATE. As outras consultas só explicam o resultado.
 */
export async function validarCupom(codigoDaLoja: string, codigoDoCupom: string, compra: number | null): Promise<Validacao> {
  const banco = conexoesDaLoja();
  const lojas = await banco.query<{ id: string }>("SELECT id FROM loja WHERE codigo_hash = $1", [
    protegerCodigo(codigoDaLoja),
  ]);
  const loja = lojas.rows[0]?.id;
  if (!loja) return { ok: false, motivo: "loja_desconhecida" };

  const chave = chaveDeTentativas(loja);
  const { rows } = await banco.query<{ bloqueada: boolean }>("SELECT tentativa_bloqueada($1) AS bloqueada", [chave]);
  if (rows[0]?.bloqueada) return { ok: false, motivo: "bloqueado" };

  const codigo = limparCodigoDoCupom(codigoDoCupom);
  // Lida antes do uso: depois dele, uma falha aqui esconderia do caixa um cupom já aceito.
  const promocao = await banco.query<{ titulo: string } & Vantagem>(
    `SELECT o.titulo, ${colunasDaVantagem("c")} FROM cupom c JOIN oferta o ON o.id = c.oferta_id WHERE c.codigo = $1`,
    [codigo],
  );
  try {
    const uso = await banco.query<{ economia: number | null }>("SELECT usar_cupom($1, $2, $3) AS economia", [codigo, loja, compra]);
    await banco
      .query("SELECT limpar_tentativas($1)", [chave])
      .catch((erro: Error) => console.error("Falha ao zerar as tentativas da loja:", erro.message));
    return { ok: true, ...promocao.rows[0]!, compra, economia: uso.rows[0]!.economia };
  } catch (erro) {
    const motivo = RECUSAS.find((recusa) => recusa === (erro as Error).message);
    if (!motivo) throw erro;
    if (motivo === "cupom_inexistente") await banco.query("SELECT reservar_tentativa($1)", [chave]);
    if (motivo !== "cupom_usado") return { ok: false, motivo };
    const usado = await banco.query<{ quando: Date }>("SELECT usado_em AS quando FROM cupom WHERE codigo = $1", [codigo]);
    return { ok: false, motivo, usadoEm: usado.rows[0]?.quando };
  }
}
