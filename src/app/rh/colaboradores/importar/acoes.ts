"use server";

import { exigirPapel } from "@/acesso/exigir";
import { conferirPlanilha, importarPlanilha, type ResultadoDaImportacao } from "@/colaboradores/importar";

async function bytesDo(formulario: FormData): Promise<Uint8Array> {
  const arquivo = formulario.get("arquivo");
  return arquivo instanceof File ? new Uint8Array(await arquivo.arrayBuffer()) : new Uint8Array();
}

export async function conferir(formulario: FormData): Promise<ResultadoDaImportacao> {
  const contexto = await exigirPapel("rh");
  return conferirPlanilha(contexto, await bytesDo(formulario));
}

export async function importar(formulario: FormData): Promise<ResultadoDaImportacao> {
  const contexto = await exigirPapel("rh");
  return importarPlanilha(contexto, await bytesDo(formulario));
}
