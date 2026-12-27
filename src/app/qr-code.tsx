import { gerarQr } from "@/cupons/qr";

const MARGEM = 4; // a norma pede quatro quadrados claros em volta

export function QrCode({ texto, rotulo }: { texto: string; rotulo: string }) {
  const desenho = gerarQr(texto);
  const lado = desenho.length + MARGEM * 2;
  const escuros = desenho.flatMap((linha, y) =>
    linha.flatMap((escuro, x) => (escuro ? `M${x + MARGEM} ${y + MARGEM}h1v1h-1z` : [])),
  );
  return (
    <svg
      role="img"
      aria-label={rotulo}
      viewBox={`0 0 ${lado} ${lado}`}
      width={192}
      height={192}
      shapeRendering="crispEdges"
      style={{ justifySelf: "center", maxWidth: "100%" }}
    >
      <path d={`M0 0h${lado}v${lado}h-${lado}z`} fill="#fff" />
      <path d={escuros.join("")} fill="#000" />
    </svg>
  );
}
