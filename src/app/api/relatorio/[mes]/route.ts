import { rota } from "@/acesso/rota";
import { montarRelatorio } from "@/relatorio/arquivo";

export const GET = rota<{ mes: string }>(["rh"], async ({ banco, parametros: { mes } }) => {
  const arquivo = await montarRelatorio(banco, mes);
  if (!arquivo) return null;
  return new Response(arquivo, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="relatorio-${mes}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
});
