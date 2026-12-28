"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Campos } from "@/app/campos";
import type { DadosDaEmpresa } from "@/empresas/cadastrar-empresa";
import estilos from "../admin.module.css";
import { LinkDeAcesso } from "../link-de-acesso";
import { agir, cadastrar, editar, type EstadoDoCadastro } from "./acoes";

const INICIO: EstadoDoCadastro = { dados: { nome: "", cnpj: "", emailDoRh: "", preco: "" }, erros: {} };

const CAMPOS = [
  { nome: "nome", rotulo: "Nome da empresa", tipo: "text" },
  { nome: "cnpj", rotulo: "CNPJ", tipo: "text" },
  { nome: "emailDoRh", rotulo: "E-mail do RH", tipo: "email" },
  {
    nome: "preco",
    rotulo: "Valor por pessoa ao mês, em reais",
    teclado: "decimal",
    ajuda: "Serve para calcular o retorno no painel do RH. Vale para os próximos fechamentos. Se ainda não foi combinado, deixe em branco.",
  },
] as const;

export function FormularioDeEmpresa() {
  const [estado, enviar, enviando] = useActionState(cadastrar, INICIO);

  return (
    <form action={enviar} className="formulario" noValidate>
      <Campos campos={CAMPOS} dados={estado.dados} erros={estado.erros} />
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Cadastrar e convidar"}
      </button>
      <p role="status">{estado.aviso}</p>
      <LinkDeAcesso link={estado.link} />
    </form>
  );
}

export function FormularioDeEdicao({ empresaId, dados }: { empresaId: string; dados: DadosDaEmpresa }) {
  const [estado, enviar, enviando] = useActionState(editar, { dados, erros: {} });
  return (
    <form action={enviar} className="formulario" noValidate>
      <input type="hidden" name="empresaId" value={empresaId} />
      <Campos campos={CAMPOS} dados={estado.dados} erros={estado.erros} />
      <p className={estilos.ajuda}>Trocar o e-mail do RH passa o acesso para outra pessoa. A atual sai na hora.</p>
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Salvar"}
      </button>
      <p role="status">{estado.aviso}</p>
      <LinkDeAcesso link={estado.link} />
    </form>
  );
}

type AcoesProps = { empresaId: string; nome: string; ativa: boolean; temRh: boolean };

export function AcoesDaEmpresa({ empresaId, nome, ativa, temRh }: AcoesProps) {
  const [estado, enviar, enviando] = useActionState(agir, null);
  const botao = (acao: string, rotulo: string, descricao = `${rotulo}: ${nome}`) => (
    <button name="acao" value={acao} className="botao-de-texto" disabled={enviando} aria-label={descricao}>
      {rotulo}
    </button>
  );
  return (
    <form action={enviar} className={estilos.acoes}>
      <input type="hidden" name="empresaId" value={empresaId} />
      <Link href={`/admin/empresas/${empresaId}`} className={`link ${estilos.editar}`} aria-label={`Editar: ${nome}`}>
        Editar
      </Link>
      {ativa && temRh && botao("convite", "Reenviar convite", `Reenviar convite para ${nome}`)}
      {ativa ? botao("suspender", "Suspender") : botao("reativar", "Reativar")}
      <span role="status" className={estado?.falhou ? "erro" : undefined}>
        {estado?.texto}
      </span>
      <LinkDeAcesso link={estado?.link} />
    </form>
  );
}
