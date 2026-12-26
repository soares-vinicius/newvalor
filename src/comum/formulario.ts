import { semNulo } from "./texto";

/** Texto de um campo enviado. Arquivo ou campo ausente vira texto vazio. */
export function campo(dados: FormData, nome: string): string {
  const valor = dados.get(nome);
  return typeof valor === "string" ? semNulo(valor) : "";
}
