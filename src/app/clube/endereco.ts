import { escreverCentavos } from "@/comum/formatar";
import type { Filtro } from "@/ofertas/buscar";

export function endereco({ busca: palavras, marca, categoria, cidade, perto = [], precoMaximo, ordem }: Filtro, pagina = 1): string {
  const busca = new URLSearchParams();
  if (palavras) busca.set("busca", palavras);
  if (marca) busca.set("loja", marca);
  if (categoria) busca.set("categoria", categoria);
  if (cidade) busca.set("cidade", cidade);
  for (const proxima of perto) busca.append("perto", proxima);
  if (precoMaximo) busca.set("ate", escreverCentavos(precoMaximo));
  if (ordem) busca.set("ordem", ordem);
  if (pagina > 1) busca.set("pagina", String(pagina));
  return busca.size > 0 ? `/clube?${busca}` : "/clube";
}

/** A página de pedir uma loja, com o que já se sabe preenchido. */
export function enderecoDoPedido(sabido: { nome?: string; cidade?: string }): string {
  const busca = new URLSearchParams();
  if (sabido.nome) busca.set("nome", sabido.nome);
  if (sabido.cidade) busca.set("cidade", sabido.cidade);
  return busca.size > 0 ? `/clube/pedir-loja?${busca}` : "/clube/pedir-loja";
}
