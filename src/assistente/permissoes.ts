import type { ContextoDeEmpresa } from "@/acesso/contexto";
import { PERMISSOES } from "./enderecos";

/** Do que o assistente pediu, só o que a pessoa pode dar. O relatório é do RH. */
export function permitidas(papel: ContextoDeEmpresa["papel"], pedidas: string | null) {
  const lista = (pedidas ?? "").split(" ");
  return PERMISSOES.filter(({ valor }) => lista.includes(valor) && (valor !== "relatorios:ler" || papel === "rh"));
}
