import type { Lugar } from "./distancia";
import municipios from "./municipios.json";

/**
 * Nome do município, sem acento, e o centro dele em latitude e longitude. Dados do IBGE, tirados do pacote
 * municipios-br 3.2.1 (domínio público, CC0). Há 240 nomes repetidos em mais de um estado: como a loja
 * não informa o estado, fica o município mais populoso.
 */
const CENTROS: Record<string, number[]> = municipios;

/** Onde fica cada cidade. A que não for encontrada fica de fora. */
export function localizarCidades(cidades: readonly string[]): Lugar[] {
  return cidades.flatMap((cidade) => {
    const chave = semAcento(cidade);
    if (!Object.hasOwn(CENTROS, chave)) return [];
    const [latitude, longitude] = CENTROS[chave]!;
    return [{ cidade, latitude: latitude!, longitude: longitude! }];
  });
}

export function semAcento(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
