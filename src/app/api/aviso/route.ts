import { rota } from "@/acesso/rota";
import { montarAviso } from "@/avisos/avisos";
import { semNulo } from "@/comum/texto";

/** public/sw.js pergunta o que mostrar. O endereço do aparelho vem no corpo, para não ficar em registro de acesso. */
export const POST = rota<object>(["colaborador"], async ({ banco, pedido }) => {
  const aviso = await montarAviso(banco, semNulo((await pedido.text()).slice(0, 1000)));
  return aviso && Response.json(aviso, { headers: { "Cache-Control": "private, no-store" } });
});
