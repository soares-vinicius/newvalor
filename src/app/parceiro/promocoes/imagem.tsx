"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ALTURA_DA_IMAGEM as ALTURA, enderecoDaImagem, LARGURA_DA_IMAGEM as LARGURA } from "@/app/foto";
import { LIMITES } from "@/ofertas/validar";
import estilos from "./promocoes.module.css";

/** O que o Parceiro fez com a imagem nesta tela. Null: deixou como está. */
export type ImagemEscolhida = Blob | "apagar" | null;

/** Corta no centro e reduz no próprio aparelho. Redesenhar também tira o local e os outros dados que a câmera grava. */
async function reduzir(arquivo: File): Promise<Blob> {
  const imagem = await createImageBitmap(arquivo);
  const escala = Math.max(LARGURA / imagem.width, ALTURA / imagem.height);
  const [largura, altura] = [imagem.width * escala, imagem.height * escala];
  const tela = document.createElement("canvas");
  tela.width = LARGURA;
  tela.height = ALTURA;
  const pincel = tela.getContext("2d")!;
  pincel.fillStyle = "#fff"; // JPEG não tem transparência
  pincel.fillRect(0, 0, LARGURA, ALTURA);
  pincel.imageSmoothingQuality = "high";
  pincel.drawImage(imagem, (LARGURA - largura) / 2, (ALTURA - altura) / 2, largura, altura);
  imagem.close();
  for (const qualidade of [0.85, 0.7, 0.5, 0.3]) {
    const foto = await new Promise<Blob | null>((pronto) => tela.toBlob(pronto, "image/jpeg", qualidade));
    if (foto && foto.size <= LIMITES.imagem) return foto;
  }
  throw new Error("Imagem grande demais.");
}

type Props = {
  /** A imagem já guardada. */
  atual: string | null;
  escolhida: ImagemEscolhida;
  aoEscolher: (imagem: ImagemEscolhida) => void;
  erro?: string;
};

export function EscolhaDaImagem({ atual, escolhida, aoEscolher, erro }: Props) {
  const [ilegivel, setIlegivel] = useState(false);
  const [previa, setPrevia] = useState<string | null>(null);
  useEffect(() => () => void (previa && URL.revokeObjectURL(previa)), [previa]);

  async function escolher(campo: HTMLInputElement) {
    const arquivo = campo.files?.[0];
    if (!arquivo) return;
    try {
      const foto = await reduzir(arquivo);
      setIlegivel(false);
      setPrevia(URL.createObjectURL(foto));
      aoEscolher(foto);
    } catch {
      setIlegivel(true);
    }
    campo.value = ""; // permite escolher o mesmo arquivo de novo
  }

  const endereco = escolhida === "apagar" ? null : escolhida ? previa : atual && enderecoDaImagem(atual);
  const mensagem = ilegivel ? "Não conseguimos abrir este arquivo. Escolha uma imagem JPG, PNG ou WebP." : erro;
  return (
    <div>
      {endereco && (
        <Image
          src={endereco}
          alt="Prévia da imagem"
          width={LARGURA}
          height={ALTURA}
          unoptimized
          className={estilos.previa}
        />
      )}
      <label htmlFor="imagem">{endereco ? "Trocar imagem" : "Escolher imagem"}</label>
      <p id="ajuda-imagem" className="ajuda">
        Opcional. Sem ela, usamos uma foto da categoria. A imagem é cortada no centro, um pouco mais larga que alta.
      </p>
      <input
        id="imagem"
        type="file"
        accept="image/*"
        aria-invalid={!!mensagem}
        aria-describedby={mensagem ? "ajuda-imagem erro-imagem" : "ajuda-imagem"}
        onChange={(evento) => void escolher(evento.currentTarget)}
      />
      <p id="erro-imagem" role="alert" className="erro">
        {mensagem}
      </p>
      {endereco && (
        <button
          type="button"
          className="botao-de-texto"
          onClick={() => {
            setIlegivel(false);
            setPrevia(null);
            aoEscolher(atual ? "apagar" : null);
          }}
        >
          Tirar imagem
        </button>
      )}
    </div>
  );
}
