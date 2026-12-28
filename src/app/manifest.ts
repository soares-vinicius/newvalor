import type { MetadataRoute } from "next";
import { NOME_PRODUTO } from "@/config/produto";

/** Deixa instalar o site na tela inicial do celular. */
export default function manifesto(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: NOME_PRODUTO,
    short_name: NOME_PRODUTO,
    description: "Clube de descontos que a empresa oferece aos colaboradores.",
    lang: "pt-BR",
    start_url: "/clube", // quem não entrou vai para a entrada
    scope: "/",
    display: "standalone",
    background_color: "#0b1f3f",
    theme_color: "#0b1f3f",
    icons: [
      { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png" },
      // O Android recorta este em círculo ou gota: o desenho fica no centro.
      { src: "/icones/recortavel-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
