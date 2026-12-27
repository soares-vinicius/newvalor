import type { PoolClient } from "pg";
import { LIMITES } from "./validar";

/** "manter" deixa como está; um Buffer é uma imagem nova. */
export type MudancaDaImagem = "manter" | "apagar" | Buffer;

/** Só aceita o JPEG que a tela gera, já reduzido. */
export function imagemAceita(imagem: MudancaDaImagem): boolean {
  if (typeof imagem === "string") return true;
  return imagem.length <= LIMITES.imagem && imagem.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
}

export async function guardarImagem(banco: PoolClient, imagem: Buffer): Promise<string> {
  const { rows } = await banco.query<{ id: string }>(
    "INSERT INTO imagem_da_oferta (marca_id, jpeg) VALUES (ctx_marca(), $1) RETURNING id",
    [imagem],
  );
  return rows[0]!.id;
}
