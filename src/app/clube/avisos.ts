"use server";

import { exigirPapel } from "@/acesso/exigir";
import { aparelhoLigado, desligarAparelho, ligarAparelho } from "@/avisos/avisos";
import { semNulo } from "@/comum/texto";

// O endereço vem do navegador, por isso passa por String antes do banco.

export async function ligarAvisos(endereco: string): Promise<boolean> {
  return ligarAparelho(await exigirPapel("colaborador"), semNulo(String(endereco)));
}

export async function desligarAvisos(endereco: string): Promise<void> {
  await desligarAparelho(await exigirPapel("colaborador"), semNulo(String(endereco)));
}

export async function avisosLigados(endereco: string): Promise<boolean> {
  return aparelhoLigado(await exigirPapel("colaborador"), semNulo(String(endereco)));
}
