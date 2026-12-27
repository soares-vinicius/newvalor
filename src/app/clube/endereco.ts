import type { Filtro } from "@/ofertas/buscar";

export function endereco({ busca: palavras, marca, categoria, cidade, perto = [], ordem }: Filtro, pagina = 1): string {
  const busca = new URLSearchParams();
  if (palavras) busca.set("busca", palavras);
  if (marca) busca.set("loja", marca);
  if (categoria) busca.set("categoria", categoria);
  if (cidade) busca.set("cidade", cidade);
  for (const proxima of perto) busca.append("perto", proxima);
  if (ordem) busca.set("ordem", ordem);
  if (pagina > 1) busca.set("pagina", String(pagina));
  return busca.size > 0 ? `/clube?${busca}` : "/clube";
}
