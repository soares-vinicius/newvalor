"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { comErros, lerPromocao, type EstadoDaPromocao } from "@/app/parceiro/promocoes/envio";
import { editarOferta } from "@/ofertas/ofertas";

/** "versao" é a que a pessoa abriu para editar. */
export async function salvar(versao: string, anterior: EstadoDaPromocao, formulario: FormData): Promise<EstadoDaPromocao> {
  const contexto = await exigirPapel("admin");
  const enviada = await lerPromocao(formulario);
  const { ofertaId, campos, lojas, imagem } = enviada;
  const resultado = await editarOferta(contexto, ofertaId, campos, lojas, imagem, versao);
  if (!resultado.ok) {
    return comErros(anterior, enviada, resultado, "Alguém mudou ou encerrou esta promoção. Abra de novo pela lista e confira.");
  }
  revalidatePath("/admin/promocoes", "layout");
  redirect("/admin/promocoes/todas");
}
