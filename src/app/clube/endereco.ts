import type { Filtro } from "@/ofertas/buscar";

export function endereco({ categoria, cidade, perto = [] }: Filtro, pagina = 1): string {
  const busca = new URLSearchParams();
  if (categoria) busca.set("categoria", categoria);
  if (cidade) busca.set("cidade", cidade);
  for (const proxima of perto) busca.append("perto", proxima);
  if (pagina > 1) busca.set("pagina", String(pagina));
  return busca.size > 0 ? `/clube?${busca}` : "/clube";
}
