"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirEntrada } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { confirmarTroca, pedirTroca, type Confirmacao, type Pedido } from "@/perfil/email";
import { apagarCpf, apagarFoto, guardarCpf, guardarFoto, MAIOR_FOTO, salvarPerfil } from "@/perfil/perfil";
import {
  CAMPOS_DO_PERFIL,
  formatarCep,
  formatarTelefone,
  type DadosDoPerfil,
  type ErrosDoPerfil,
} from "@/perfil/validar";

export type EstadoDosDados = { dados: DadosDoPerfil; erros: ErrosDoPerfil; aviso?: string };

export async function salvar(_: EstadoDosDados, formulario: FormData): Promise<EstadoDosDados> {
  const contexto = await exigirEntrada();
  const digitados = Object.fromEntries(CAMPOS_DO_PERFIL.map((nome) => [nome, campo(formulario, nome)])) as DadosDoPerfil;
  const resultado = await salvarPerfil(contexto, digitados);
  if (!resultado.ok) return { dados: digitados, erros: resultado.erros };
  revalidatePath("/inicio"); // sem isto, o botão Voltar mostraria a saudação com o nome antigo
  const { dados } = resultado;
  return {
    dados: { ...dados, telefone: formatarTelefone(dados.telefone), cep: formatarCep(dados.cep) },
    erros: {},
    aviso: "Dados salvos.",
  };
}

export type EstadoDoCpf = { erros: { cpf?: string }; aviso?: string };

/** O número digitado nunca volta para a tela, nem quando há erro. */
export async function salvarCpf(_: EstadoDoCpf, formulario: FormData): Promise<EstadoDoCpf> {
  const contexto = await exigirEntrada();
  if (campo(formulario, "acao") === "apagar") {
    await apagarCpf(contexto);
    revalidatePath("/perfil");
    return { erros: {}, aviso: "CPF apagado." };
  }
  if (!(await guardarCpf(contexto, campo(formulario, "cpf")))) {
    return { erros: { cpf: "Este CPF não é válido. Use só números, até 11." } };
  }
  revalidatePath("/perfil");
  return { erros: {}, aviso: "CPF salvo." };
}

export type EstadoDaFoto = { erro?: string; aviso?: string };

export async function salvarFoto(_: EstadoDaFoto, formulario: FormData): Promise<EstadoDaFoto> {
  const contexto = await exigirEntrada();
  const foto = formulario.get("foto");
  if (foto === null) {
    await apagarFoto(contexto);
    revalidatePath("/perfil");
    return { aviso: "Foto apagada." };
  }
  const aceita =
    foto instanceof File && foto.size <= MAIOR_FOTO && (await guardarFoto(contexto, Buffer.from(await foto.arrayBuffer())));
  if (!aceita) return { erro: "Não foi possível salvar esta foto. Escolha outra." };
  revalidatePath("/perfil");
  return { aviso: "Foto salva." };
}

export type EstadoDoEmail = { etapa: "pedir" | "confirmar"; email: string; erro?: string; aviso?: string };

const ERROS: Record<Exclude<Pedido, "enviado"> | Exclude<Confirmacao, "trocado">, string> = {
  email_invalido: "Confira o e-mail. Exemplo: nome@empresa.com.br",
  mesmo_email: "Este já é o seu e-mail.",
  bloqueado: "Foram muitos pedidos. Espere 15 minutos e tente de novo.",
  nao_enviado: "Não foi possível enviar os códigos. Tente de novo.",
  demonstracao: "A troca de e-mail fica desligada na demonstração.",
  codigo_invalido: "Um dos códigos não confere ou já venceu. Confira os dois ou recomece.",
  email_em_uso: "Este e-mail não pode ser usado. Escolha outro.",
};

export async function trocarEmail(_: EstadoDoEmail, formulario: FormData): Promise<EstadoDoEmail> {
  const contexto = await exigirEntrada();
  const email = campo(formulario, "email").trim();
  const acao = campo(formulario, "acao");
  if (acao === "recomecar") return { etapa: "pedir", email };
  if (acao === "confirmar") {
    const resposta = await confirmarTroca(contexto, {
      email,
      doAtual: campo(formulario, "codigoAtual"),
      doNovo: campo(formulario, "codigoNovo"),
    });
    if (resposta === "trocado") redirect("/entrar");
    return { etapa: resposta === "email_em_uso" ? "pedir" : "confirmar", email, erro: ERROS[resposta] };
  }
  const pedido = await pedirTroca(contexto, email);
  if (pedido !== "enviado") return { etapa: "pedir", email, erro: ERROS[pedido] };
  return { etapa: "confirmar", email, aviso: "Enviamos dois códigos. Eles valem por 10 minutos." };
}
