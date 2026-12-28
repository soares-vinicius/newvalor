import type pg from "pg";
import type { Contexto } from "@/acesso/contexto";
import { VERSAO_DOS_TERMOS } from "@/termos/texto";

type Linha = {
  papel: "colaborador" | "rh" | "admin" | "parceiro";
  empresa_id: string | null;
  colaborador_id: string | null;
  termos_versao: string | null;
  marca_id: string | null;
  familiar: boolean;
};

/** Lê o papel e a empresa no banco a cada pedido. Null: a pessoa não tem mais acesso. */
export async function buscarContexto(banco: pg.Pool, usuarioId: string): Promise<Contexto | null> {
  const { rows } = await banco.query<Linha>("SELECT * FROM contexto_do_usuario($1)", [usuarioId]);
  const linha = rows[0];
  if (linha?.papel === "admin") return { papel: "admin", usuarioId };
  if (linha?.papel === "parceiro" && linha.marca_id) return { papel: "parceiro", usuarioId, marcaId: linha.marca_id };
  if (!linha?.empresa_id) return null;
  if (linha.papel === "rh") return { papel: "rh", usuarioId, empresaId: linha.empresa_id };
  if (linha.papel === "colaborador" && linha.colaborador_id) {
    return {
      papel: "colaborador",
      usuarioId,
      empresaId: linha.empresa_id,
      colaboradorId: linha.colaborador_id,
      // Texto novo pede aceite novo.
      termosAceitos: linha.termos_versao === VERSAO_DOS_TERMOS,
      ...(linha.familiar && { familiar: true as const }),
    };
  }
  return null;
}
