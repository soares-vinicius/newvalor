import estilos from "./icone.module.css";

/**
 * Desenhos próprios, em duas camadas translúcidas numa grade de 24. Onde elas se cruzam, a cor escurece.
 * Cada par é [camada de trás, camada da frente].
 */
const DESENHOS = {
  alimentacao: [
    "M14.5 5a8 8 0 1 1 0 16 8 8 0 0 1 0-16z",
    "M4 3h1.4v5h1V3h1.4v5h1V3h1.4v6.2a3.2 3.2 0 0 1-2 3V20a1.3 1.3 0 0 1-2.6 0v-7.8a3.2 3.2 0 0 1-2-3z",
  ],
  casa: [
    "M11.3 2.8a1 1 0 0 1 1.4 0l9 8a1 1 0 0 1-.7 1.7H3a1 1 0 0 1-.7-1.7z",
    "M5 9h14v11a1 1 0 0 1-1 1h-4v-6h-4v6H6a1 1 0 0 1-1-1z",
  ],
  educacao: [
    "M6 9h12v7.5c0 2-3 3.5-6 3.5s-6-1.5-6-3.5z",
    "M12 4l11 5.5-1 .5v6.5h-1.6v-5.7L12 15 1 9.5z",
  ],
  lazer: ["M16 3a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z", "M9 8l4.4 6.8L16 11.5l6 8.5H2z"],
  viagens: [
    "M12 5a8 8 0 1 1 0 16 8 8 0 0 1 0-16z",
    "M12 1.5a1.6 1.6 0 0 1 1.6 1.6v5.4l8 5v2.2l-8-2.5V18l2.4 1.9v1.8L12 20.6l-4 1.1v-1.8l2.4-1.9v-4.8l-8 2.5v-2.2l8-5V3.1A1.6 1.6 0 0 1 12 1.5z",
  ],
  mercado: [
    "M12 3a6 6 0 0 1 6 6v5h-2.4V9a3.6 3.6 0 0 0-7.2 0v5H6V9a6 6 0 0 1 6-6z",
    "M3 10h18l-2 9.4a2 2 0 0 1-2 1.6H7a2 2 0 0 1-2-1.6z",
  ],
  moda: [
    "M8 3a4 4 0 0 0 8 0l6 3.5L20 12l-3-1v3H7v-3l-3 1-2-5.5z",
    "M7 8h10v12a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1z",
  ],
  saude: [
    "M12 21C5 16 2 12.5 2 8.5A5.5 5.5 0 0 1 12 5.3 5.5 5.5 0 0 1 22 8.5c0 4-3 7.5-10 12.5z",
    "M10.5 7h3v3h3v3h-3v3h-3v-3h-3v-3h3z",
  ],
  servicos: [
    "M9 3h6a2 2 0 0 1 2 2v7h-2.4V5.4H9.4V12H7V5a2 2 0 0 1 2-2z",
    "M4 8h16a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a1 1 0 0 1 1-1z",
  ],
  outros: ["M4 3h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z", "M15 9a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"],
  promocoes: [
    "M15.5 2.5a6 6 0 1 1 0 12 6 6 0 0 1 0-12z",
    "M4 5h7.5L20 13.5a1 1 0 0 1 0 1.4L14 21a1 1 0 0 1-1.4 0L3 11.5V6a1 1 0 0 1 1-1zM7 7.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z",
  ],
  lojas: ["M5 3h14l3 8H2z", "M4 8h16v12a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z"],
  empresas: [
    "M4 3h9a1 1 0 0 1 1 1v17H3V4a1 1 0 0 1 1-1z",
    "M10 9h10a1 1 0 0 1 1 1v11H10zM13 12v2h1.5v-2zM16.5 12v2H18v-2zM13 16v2h1.5v-2zM16.5 16v2H18v-2z",
  ],
  marcas: ["M7.5 11h9v11L12 19l-4.5 3z", "M12 2a7 7 0 1 1 0 14 7 7 0 0 1 0-14z"],
  colaboradores: [
    "M16 5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM16 13c4 0 6 2.5 6 7H10c0-4.5 2-7 6-7z",
    "M8.5 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM8.5 12.5c4.3 0 6.5 2.8 6.5 8H2c0-5.2 2.2-8 6.5-8z",
  ],
  equipe: [
    "M12 2l9 3.5V11c0 5.5-3.5 9.3-9 11-5.5-1.7-9-5.5-9-11V5.5z",
    "M12 6.5a2.75 2.75 0 1 1 0 5.5 2.75 2.75 0 0 1 0-5.5zM12 13c3.2 0 5 1.6 5 4.2A12 12 0 0 1 12 20a12 12 0 0 1-5-2.8C7 14.6 8.8 13 12 13z",
  ],
  painel: ["M3 12h5v9H3zM16 7h5v14h-5z", "M7 4h5v17H7zM2 20h20v2H2z"],
  assistente: [
    "M9 3h11a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z",
    "M4 8h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H9l-4 3.5V18H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM6.5 12v2h2v-2zM11.5 12v2h2v-2z",
  ],
  conferida: [
    "M12 2l8 3v6c0 5-3.3 9-8 11-4.7-2-8-6-8-11V5z",
    "M16.6 7.6l1.8 1.8-7.4 7.4-4.4-4.4 1.8-1.8 2.6 2.6z",
  ],
  validade: [
    "M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
    "M7 2.5h2V5h6V2.5h2V5h4v5.5H3V5h4zM12.5 13H18v5h-5.5z",
  ],
  limite: [
    "M6 3h15a1 1 0 0 1 1 1v3a2 2 0 0 0 0 4v3a1 1 0 0 1-1 1H6z",
    "M3 8h14a1 1 0 0 1 1 1v3a2 2 0 0 0 0 4v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-3a2 2 0 0 0 0-4V9a1 1 0 0 1 1-1z",
  ],
  cupons: [
    "M7 3h14a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H7z",
    "M3 7h14a1 1 0 0 1 1 1v3.5a1.75 1.75 0 0 0 0 3.5v4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM6 11v1.6h7V11zM6 14.4V16h5v-1.6z",
  ],
  favoritos: [
    "M16 13.5C12.2 10.8 10.5 8.8 10.5 6.4A3.2 3.2 0 0 1 16 4.3a3.2 3.2 0 0 1 5.5 2.1c0 2.4-1.7 4.4-5.5 7.1z",
    "M9.5 21C4.6 17.3 2 14.6 2 11.4A4.2 4.2 0 0 1 9.5 8.8 4.2 4.2 0 0 1 17 11.4c0 3.2-2.6 5.9-7.5 9.6z",
  ],
  avisos: [
    "M12 14.5a4 4 0 0 1 4 4 4 4 0 0 1-8 0 4 4 0 0 1 4-4z",
    "M12 2a1.3 1.3 0 0 1 1.3 1.3v.8A6 6 0 0 1 18 10v4.5l2 2.5v1H4v-1l2-2.5V10a6 6 0 0 1 4.7-5.9v-.8A1.3 1.3 0 0 1 12 2z",
  ],
  perfil: [
    "M12 12.5c5.5 0 8.5 3 8.5 8.5h-17c0-5.5 3-8.5 8.5-8.5z",
    "M12 3a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11z",
  ],
  local: [
    "M12 15.5c5.5 0 9 1.3 9 3s-3.5 3-9 3-9-1.3-9-3 3.5-3 9-3z",
    "M12 2a7 7 0 0 1 7 7c0 4.5-4 8-7 10.5C9 17 5 13.5 5 9a7 7 0 0 1 7-7zM12 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
  ],
} as const;

export type NomeDoIcone = keyof typeof DESENHOS;

/** Sempre ao lado de um texto que diz a mesma coisa, por isso o leitor de tela o ignora. */
export function Icone({ nome, tamanho = 20 }: { nome: NomeDoIcone; tamanho?: number }) {
  const [tras, frente] = DESENHOS[nome];
  return (
    <svg className={estilos.icone} width={tamanho} height={tamanho} viewBox="0 0 24 24" aria-hidden="true">
      <path d={tras} className={estilos.tras} />
      <path d={frente} className={estilos.frente} fillRule="evenodd" />
    </svg>
  );
}
