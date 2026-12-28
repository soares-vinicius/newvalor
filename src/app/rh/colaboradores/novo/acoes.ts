"use server";

import { exigirPapel } from "@/acesso/exigir";
import { cadastrarColaborador, type DadosDaPessoa } from "@/colaboradores/importar";
import { campo } from "@/comum/formulario";
import { entradaPorSenha } from "@/config/entrada";

export type EstadoDaPessoa = {
  dados: Required<DadosDaPessoa>;
  erros: Partial<Record<keyof DadosDaPessoa, string>>;
  aviso?: string;
};

const VAZIO: Required<DadosDaPessoa> = { email: "", cpf: "", matricula: "" };

export async function cadastrar(_: EstadoDaPessoa, formulario: FormData): Promise<EstadoDaPessoa> {
  const contexto = await exigirPapel("rh");
  const dados = { email: campo(formulario, "email"), cpf: campo(formulario, "cpf"), matricula: campo(formulario, "matricula") };
  const resultado = await cadastrarColaborador(contexto, dados);
  if (!resultado.ok) return { dados, erros: resultado.erros };
  const email = dados.email.trim();
  if (resultado.situacao === "nova" && entradaPorSenha()) {
    const com = email ? `, com este CPF ou matrícula e o e-mail ${email}` : "";
    return { dados: VAZIO, erros: {}, aviso: `Pessoa cadastrada. Ela cria a senha pelo convite, em “Divulgar o clube”${com}.` };
  }
  if (!email && resultado.situacao === "nova") {
    return { dados: VAZIO, erros: {}, aviso: "Pessoa cadastrada sem e-mail. Mostre a ela o convite, em “Divulgar o clube”." };
  }
  const avisos = {
    nova: `${email} já pode entrar com o código enviado por e-mail.`,
    atualizada: `Esta pessoa já estava na lista e agora pode entrar com ${email}.`,
    a_confirmar: `O e-mail só muda para ${email} depois que a pessoa entrar com o atual e confirmar. Avise a pessoa.`,
    matricula: "Matrícula gravada.",
    igual: "Esta pessoa já estava na lista. Nada mudou.",
  };
  return { dados: VAZIO, erros: {}, aviso: avisos[resultado.situacao] };
}
