import type { MetadataRoute } from "next";
import { variavel } from "@/config/ambiente";
import { emDemonstracao } from "@/config/demonstracao";
import { listarPublicas } from "@/ofertas/buscar";
import { enderecoPublico } from "@/ofertas/endereco";

export const dynamic = "force-dynamic"; // as promoções mudam sem uma publicação nova do site

/** Endereços que os buscadores devem ler. A demonstração fica fora deles. */
export default async function mapaDoSite(): Promise<MetadataRoute.Sitemap> {
  if (emDemonstracao()) return [];
  const site = variavel("SITE_URL");
  return [{ url: site }, ...(await listarPublicas()).map((oferta) => ({ url: `${site}${enderecoPublico(oferta)}` }))];
}
