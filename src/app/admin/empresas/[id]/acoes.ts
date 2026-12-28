"use server";

import { revalidatePath } from "next/cache";
import { exigirPapel } from "@/acesso/exigir";
import { campo } from "@/comum/formulario";
import { desligarLogin, salvarLogin, type DadosDoLogin } from "@/login-da-empresa/configurar";

export type EstadoDoLogin = {
  dados: DadosDoLogin;
  obrigatorio: boolean;
  erros: Partial<Record<keyof DadosDoLogin, string>>;
  aviso?: string;
};

const TEXTOS = {
  emissor: { invalido: "O serviço não respondeu ou este não é o endereço exato dele. Confira com a TI da empresa." },
  cliente: { invalido: "Preencha o ID do cliente." },
  segredo: { faltando: "Preencha o segredo. Ele é pedido de novo quando o endereço ou o ID muda." },
  dominios: {
    invalido: "Confira os domínios. Exemplo: empresa.com.br",
    aberto: "Este domínio é aberto a qualquer pessoa. Use só os da empresa.",
    repetido: "Um destes domínios já está no login de outra empresa.",
  },
};
const MOTIVOS = {
  demonstracao: "Na demonstração, o login da empresa não muda.",
  inexistente: "Esta empresa não existe mais. Volte para a lista.",
};

export async function agirNoLogin(_: EstadoDoLogin, formulario: FormData): Promise<EstadoDoLogin> {
  const contexto = await exigirPapel("admin");
  const empresaId = campo(formulario, "empresaId");
  if (campo(formulario, "acao") === "desligar") {
    await desligarLogin(contexto, empresaId);
    revalidatePath("/admin/empresas", "layout");
    return {
      dados: { emissor: "", cliente: "", segredo: "", dominios: "" },
      obrigatorio: false,
      erros: {},
      aviso: "Login da empresa desligado. Todos entram por código.",
    };
  }
  const dados = {
    emissor: campo(formulario, "emissor"),
    cliente: campo(formulario, "cliente"),
    segredo: campo(formulario, "segredo"),
    dominios: campo(formulario, "dominios"),
  };
  const obrigatorio = campo(formulario, "obrigatorio") !== "";
  const resultado = await salvarLogin(contexto, empresaId, dados, obrigatorio);
  dados.segredo = ""; // não volta para a tela
  if (resultado.ok) {
    revalidatePath("/admin/empresas", "layout");
    return { dados, obrigatorio, erros: {}, aviso: "Login da empresa ligado. Entre com uma conta da empresa para testar." };
  }
  if ("motivo" in resultado) return { dados, obrigatorio, erros: {}, aviso: MOTIVOS[resultado.motivo] };
  const erros = Object.fromEntries(
    Object.entries(resultado.erros).map(([nome, motivo]) => [nome, (TEXTOS[nome as keyof typeof TEXTOS] as Record<string, string>)[motivo]]),
  );
  return { dados, obrigatorio, erros };
}
