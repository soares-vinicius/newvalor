import { rota } from "@/acesso/rota";

/** Imagem de uma promoção. Quem não entrou só recebe a de promoção pública. */
export const GET = rota<{ id: string }>(
  ["visitante", "colaborador", "rh", "parceiro", "admin"],
  async ({ banco, parametros: { id } }) => {
    const { rows } = await banco.query<{ jpeg: Buffer }>("SELECT jpeg FROM imagem_da_oferta WHERE id::text = $1", [id]);
    if (!rows[0]) return null;
    return new Response(new Uint8Array(rows[0].jpeg), {
      headers: {
        "Content-Type": "image/jpeg",
        // Imagem nova tem outro endereço. Só no aparelho da pessoa, porque nem todos podem ver.
        "Cache-Control": "private, max-age=86400",
        Vary: "Cookie",
      },
    });
  },
);
