"use client";

import { unstable_rethrow } from "next/navigation";
import { useOptimistic, useState, type ReactNode } from "react";
import { avisar, favoritar } from "./favoritos/acoes";
import estilos from "./favoritar.module.css";

const CORACAO = "M12 20.5C5.5 16 3 12.8 3 9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 3.8-2.5 7-9 11.5z";
const SINO = "M6 17V10.5a6 6 0 0 1 12 0V17l1.5 2h-15zM10 21.5h4";

type Item = { id: string; nome: string; marcado: boolean };

export function Favoritar({ tipo, id, nome, marcado, compacto }: Item & { tipo: "oferta" | "loja"; compacto?: boolean }) {
  return (
    <Alternar
      desenho={CORACAO}
      // O nome não muda com o estado: quem diz se está marcado é o próprio botão.
      nome={tipo === "loja" ? `Loja favorita: ${nome}` : `Promoção favorita: ${nome}`}
      marcado={marcado}
      compacto={compacto}
      gravar={(marcar) => favoritar(tipo, id, marcar)}
    >
      {tipo === "loja" ? `Loja favorita: ${nome}` : "Promoção favorita"}
    </Alternar>
  );
}

export function AvisarDaLoja({ id, nome, marcado }: Item) {
  return (
    <Alternar
      desenho={SINO}
      nome={`Avisar de promoções novas: ${nome}`}
      marcado={marcado}
      gravar={(marcar) => avisar(id, marcar)}
    >
      Avisar de promoções novas
    </Alternar>
  );
}

type Props = {
  desenho: string;
  nome: string;
  marcado: boolean;
  compacto?: boolean;
  gravar: (marcar: boolean) => Promise<void>;
  children: ReactNode;
};

/** Muda na hora do toque e volta atrás se o servidor não gravar. */
function Alternar({ desenho, nome, marcado, compacto, gravar, children }: Props) {
  const [mostrado, mostrar] = useOptimistic(marcado);
  const [falhou, setFalhou] = useState(false);
  const enviar = async () => {
    mostrar(!mostrado);
    try {
      await gravar(!mostrado);
      setFalhou(false);
    } catch (erro) {
      unstable_rethrow(erro); // sessão vencida: segue para a entrada
      setFalhou(true);
    }
  };
  return (
    <form action={enviar}>
      <button
        className={compacto ? `${estilos.botao} ${estilos.compacto}` : estilos.botao}
        aria-pressed={mostrado}
        aria-label={nome}
        title={compacto ? "Favorita" : undefined}
      >
        <svg className={estilos.desenho} width={22} height={22} viewBox="0 0 24 24" aria-hidden="true">
          <path d={desenho} />
        </svg>
        {!compacto && children}
      </button>
      <p role="status" className={estilos.falha}>
        {falhou && "Não deu para salvar. Tente de novo."}
      </p>
    </form>
  );
}
