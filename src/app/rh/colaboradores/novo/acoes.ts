"use server";

import { exigirPapel } from "@/acesso/exigir";
import { cadastrarColaborador, type DadosDaPessoa } from "@/colaboradores/importar";
import { campo } from "@/comum/formulario";

export type EstadoDaPessoa = {
  dados: DadosDaPessoa;
  erros: Partial<Record<keyof DadosDaPessoa, string>>;
  aviso?: string;
};

export async function cadastrar(_: EstadoDaPessoa, formulario: FormData): Promise<EstadoDaPessoa> {
  const contexto = await exigirPapel("rh");
  const dados = { email: campo(formulario, "email"), cpf: campo(formulario, "cpf") };
  const resultado = await cadastrarColaborador(contexto, dados);
  if (!resultado.ok) return { dados, erros: resultado.erros };
  const email = dados.email.trim();
  if (!email && resultado.situacao === "nova") {
    return { dados: { email: "", cpf: "" }, erros: {}, aviso: "Pessoa cadastrada sem e-mail. Mostre a ela o convite, em “Divulgar o clube”." };
  }
  const avisos = {
    nova: `${email} já pode entrar com o código enviado por e-mail.`,
    atualizada: `Esta pessoa já estava na lista e agora pode entrar com ${email}.`,
    a_confirmar: `O e-mail só muda para ${email} depois que a pessoa entrar com o atual e confirmar. Avise a pessoa.`,
    igual: "Esta pessoa já estava na lista. Nada mudou.",
  };
  return { dados: { email: "", cpf: "" }, erros: {}, aviso: avisos[resultado.situacao] };
}
