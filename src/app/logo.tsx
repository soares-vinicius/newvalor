import { NOME_PRODUTO } from "@/config/produto";

/** Símbolo em V e nome. O nome herda a cor de quem o contém, clara ou escura. */
export function Logo() {
  return (
    <span className="logo">
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2 4h5.6L14 20h-3.6a2 2 0 0 1-1.9-1.3z" fill="var(--dourado)" />
        <path d="M16.6 4H22l-5.7 14.7a2 2 0 0 1-1.9 1.3H12l-1.1-2.8z" fill="currentColor" opacity="0.85" />
      </svg>
      {NOME_PRODUTO}
    </span>
  );
}
