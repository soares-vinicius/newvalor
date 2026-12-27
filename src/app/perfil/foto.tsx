"use client";

import Image from "next/image";
import { startTransition, useActionState, useEffect, useEffectEvent, useRef, useState } from "react";
import { Icone } from "@/app/icone";
import { salvarFoto } from "./acoes";
import estilos from "./perfil.module.css";

const LADO = 320;

/** Corta no centro e reduz no próprio aparelho. Redesenhar também tira o local e os outros dados que a câmera grava. */
async function reduzir(arquivo: File): Promise<Blob> {
  const imagem = await createImageBitmap(arquivo);
  const lado = Math.min(imagem.width, imagem.height);
  const tela = document.createElement("canvas");
  tela.width = tela.height = LADO;
  const pincel = tela.getContext("2d")!;
  pincel.fillStyle = "#fff"; // JPEG não tem transparência
  pincel.fillRect(0, 0, LADO, LADO);
  pincel.drawImage(imagem, (imagem.width - lado) / 2, (imagem.height - lado) / 2, lado, lado, 0, 0, LADO, LADO);
  imagem.close();
  return new Promise((pronto, falhou) =>
    tela.toBlob((foto) => (foto ? pronto(foto) : falhou(new Error("sem imagem"))), "image/jpeg", 0.85),
  );
}

export function FotoDoPerfil({ foto }: { foto: string | null }) {
  const [estado, enviar, enviando] = useActionState(salvarFoto, {});
  const [ilegivel, setIlegivel] = useState(false);
  const erro = ilegivel ? "Não conseguimos abrir este arquivo. Escolha uma foto JPG, PNG ou WebP." : estado.erro;

  async function escolher(campo: HTMLInputElement) {
    const arquivo = campo.files?.[0];
    if (!arquivo) return;
    try {
      const formulario = new FormData();
      formulario.set("foto", await reduzir(arquivo), "foto.jpg");
      setIlegivel(false);
      startTransition(() => enviar(formulario));
    } catch {
      setIlegivel(true);
    }
    campo.value = ""; // permite escolher o mesmo arquivo de novo
  }

  // Em conexão lenta, a pessoa pode escolher a foto antes de a página terminar de carregar.
  const campoDaFoto = useRef<HTMLInputElement>(null);
  const aoCarregar = useEffectEvent(() => void escolher(campoDaFoto.current!));
  useEffect(() => aoCarregar(), []);

  return (
    <div className="formulario">
      <div className={estilos.retrato}>
        {foto ? <Image src={foto} alt="Sua foto" width={96} height={96} unoptimized /> : <Icone nome="perfil" tamanho={56} />}
      </div>
      <div>
        <label htmlFor="foto">{foto ? "Trocar foto" : "Escolher foto"}</label>
        <input
          ref={campoDaFoto}
          id="foto"
          type="file"
          accept="image/*"
          disabled={enviando}
          aria-invalid={!!erro}
          aria-describedby={erro ? "erro-foto" : undefined}
          onChange={(evento) => void escolher(evento.currentTarget)}
        />
        <p id="erro-foto" role="alert" className="erro">
          {erro}
        </p>
      </div>
      {foto && (
        <button
          type="button"
          className="botao-de-texto"
          disabled={enviando}
          onClick={() => {
            setIlegivel(false);
            startTransition(() => enviar(new FormData()));
          }}
        >
          Apagar foto
        </button>
      )}
      <p role="status">{enviando ? "Salvando…" : !erro && estado.aviso}</p>
    </div>
  );
}
