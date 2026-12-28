import type { MetadataRoute } from "next";
import { DESCRICAO, NOME_PRODUTO } from "@/config/produto";

/** Deixa instalar o site na tela inicial do celular. */
export default function manifesto(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: NOME_PRODUTO,
    short_name: NOME_PRODUTO,
    description: DESCRICAO,
    lang: "pt-BR",
    start_url: "/inicio", // quem não entrou vai para a entrada
    scope: "/",
    display: "standalone",
    background_color: "#0f2942",
    theme_color: "#0f2942",
    // O Chrome guarda o ícone pelo endereço: se o desenho mudar, mude também o nome do arquivo.
    icons: [
      { src: "/icones/nexo-icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icones/nexo-icone-512.png", sizes: "512x512", type: "image/png" },
      // O Android recorta este em círculo ou gota: o desenho fica no centro.
      { src: "/icones/nexo-recortavel-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
