import type { RefObject } from "react";
import estilos from "./colaboradores.module.css";

type Props = {
  ref: RefObject<HTMLDialogElement | null>;
  email?: string;
  ocupado: boolean;
  aoConfirmar: () => void;
};

/** Quem usa abre com showModal() e fecha quando o desligamento termina. */
export function JanelaDeDesligar({ ref, email, ocupado, aoConfirmar }: Props) {
  return (
    <dialog ref={ref} className={estilos.janela} aria-labelledby="titulo-desligar" aria-describedby="efeito-desligar">
      <h2 id="titulo-desligar">Desligar esta pessoa?</h2>
      <p className={estilos.email}>{email}</p>
      <p id="efeito-desligar">
        O acesso é encerrado agora, mesmo se ela estiver usando o clube, e os cupons não usados são cancelados. Se ela
        convidou familiares, eles também saem. Se ela voltar, você pode reativar o acesso na ficha, mas nada disso volta.
      </p>
      <button className="botao" autoFocus disabled={ocupado} onClick={() => ref.current?.close()}>
        Manter acesso
      </button>
      <button className={`botao ${estilos.perigo}`} disabled={ocupado} onClick={aoConfirmar}>
        {ocupado ? "Desligando…" : "Desligar e bloquear"}
      </button>
    </dialog>
  );
}
