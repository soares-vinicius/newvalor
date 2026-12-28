"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { emDemonstracao } from "@/config/demonstracao";
import { enviarLembrete, mudarConvite } from "@/divulgacao/divulgacao";

const AVISOS = {
  ligar: "Convite ligado.",
  trocar: "Endereço trocado. O anterior não funciona mais: imprima o cartaz de novo.",
  desligar: "Convite desligado. Quem já entrou continua com acesso.",
};

export async function agirNoConvite(_: string, formulario: FormData): Promise<string> {
  const contexto = await exigirPapel("rh");
  const acao = campo(formulario, "acao");
  if (acao !== "ligar" && acao !== "trocar" && acao !== "desligar") return "";
  const mudou = await mudarConvite(contexto, acao);
  revalidatePath("/rh/divulgar", "layout");
  return mudou ? AVISOS[acao] : "O convite já tinha mudado. Confira como está agora.";
}

export async function lembrar(): Promise<string> {
  const contexto = await exigirPapel("rh");
  const enviou = await enviarLembrete(contexto);
  revalidatePath("/rh/divulgar");
  if (!enviou) return "Já saiu um lembrete nos últimos 7 dias.";
  if (emDemonstracao()) return "Pronto. Na demonstração, nenhum e-mail sai de verdade.";
  return "Lembrete a caminho de quem tem e-mail cadastrado e ainda não ativou a conta.";
}
