import { NOME_PRODUTO } from "@/config/produto";

/** Dois elos entrelaçados e o nome. O nome e um dos elos herdam a cor de quem os contém, clara ou escura. */
export function Logo() {
  return (
    <span className="logo">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" strokeWidth="3.2" aria-hidden="true">
        <rect x="2.6" y="2.6" width="12" height="12" rx="3.6" stroke="currentColor" />
        <rect x="9.4" y="9.4" width="12" height="12" rx="3.6" stroke="var(--acao)" />
        {/* O primeiro elo volta por cima em um dos cruzamentos. */}
        <path d="M14.6 6.6v5.2" stroke="currentColor" />
      </svg>
      {NOME_PRODUTO}
    </span>
  );
}
