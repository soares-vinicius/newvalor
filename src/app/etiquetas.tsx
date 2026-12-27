/** Palavras que o Parceiro escolheu para a promoção. */
export function Etiquetas({ etiquetas }: { etiquetas: string[] }) {
  if (etiquetas.length === 0) return null;
  return (
    <ul className="etiquetas" aria-label="Etiquetas">
      {etiquetas.map((etiqueta) => (
        <li key={etiqueta} className="etiqueta">
          {etiqueta}
        </li>
      ))}
    </ul>
  );
}
