import type { MetadataRoute } from "next";
import { variavel } from "@/config/ambiente";

export const dynamic = "force-dynamic"; // o endereço do site só é conhecido quando ele está no ar

/** Não bloqueia nada: um endereço bloqueado aqui poderia aparecer no buscador mesmo com o aviso de não mostrar. */
export default function robos(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${variavel("SITE_URL")}/sitemap.xml` };
}
