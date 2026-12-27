import type { PoolClient } from "pg";

type Cuida = { papel: "rh"; empresaId: string } | { papel: "parceiro"; marcaId: string };

/**
 * Passa o acesso do RH ou do Parceiro para outro e-mail. Devolve false se o e-mail já é o atual.
 * Cria outra conta em vez de trocar o e-mail: quem sai perde a sessão na hora, e quem entra não herda nada
 * do que a pessoa anterior escreveu. E-mail repetido chega como erro 23505, em usuario_email.
 */
export async function trocarResponsavel(banco: PoolClient, cuida: Cuida, email: string): Promise<boolean> {
  const empresaId = cuida.papel === "rh" ? cuida.empresaId : null;
  const marcaId = cuida.papel === "parceiro" ? cuida.marcaId : null;
  const { rows } = await banco.query<{ id: string; email: string }>(
    `SELECT id, email FROM usuario
      WHERE papel = $1::papel_usuario AND empresa_id IS NOT DISTINCT FROM $2::uuid AND marca_id IS NOT DISTINCT FROM $3::uuid
      ORDER BY criado_em, id LIMIT 1`,
    [cuida.papel, empresaId, marcaId],
  );
  const anterior = rows[0];
  if (anterior?.email === email) return false;
  // A data continua a mesma, para a pessoa nova ocupar o lugar da anterior como contato principal.
  const { rows: criadas } = await banco.query<{ id: string }>(
    `INSERT INTO usuario (email, papel, empresa_id, marca_id, criado_em)
     VALUES ($1, $2, $3, $4, coalesce((SELECT criado_em FROM usuario WHERE id = $5), now())) RETURNING id`,
    [email, cuida.papel, empresaId, marcaId, anterior?.id ?? null],
  );
  await registrarAcesso(banco, "dado", criadas[0]!.id, empresaId);
  if (anterior) {
    await banco.query("DELETE FROM usuario WHERE id = $1", [anterior.id]);
    await registrarAcesso(banco, "retirado", anterior.id, empresaId);
  }
  return true;
}

export async function registrarAcesso(
  banco: PoolClient,
  mudanca: "dado" | "retirado",
  usuarioId: string,
  empresaId: string | null = null,
): Promise<void> {
  await banco.query("INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id) VALUES ($1, ctx_ator(), $2, $3)", [
    empresaId,
    `acesso.${mudanca}`,
    usuarioId,
  ]);
}
