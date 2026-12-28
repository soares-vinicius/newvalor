"use server";

import { exigirPapel } from "@/acesso/exigir";
import { semNulo } from "@/comum/texto";
import { responder, type Resposta } from "@/pergunta/responder";

/** A pergunta não vai para o endereço da página nem para o registro: a pessoa pode escrever nela um dado pessoal. */
export async function perguntar(pergunta: string, perto: string[]): Promise<Resposta> {
  const contexto = await exigirPapel("colaborador");
  // A chamada pode ser montada à mão, sem respeitar os tipos.
  const cidades = Array.isArray(perto) ? perto.filter((cidade) => typeof cidade === "string") : [];
  return responder(contexto, typeof pergunta === "string" ? semNulo(pergunta) : "", cidades);
}
