"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Campos } from "@/app/campos";
import type { DadosDaLoja } from "@/lojas/lojas";
import type { DadosDaMarca } from "@/marcas/marcas";
import estilos from "../admin.module.css";
import { LinkDeAcesso } from "../link-de-acesso";
import { agir, cadastrar, editar, salvarLoja, type EstadoDoCadastro } from "./acoes";

const INICIO: EstadoDoCadastro = { dados: { nome: "", cnpj: "", emailDoParceiro: "" }, erros: {} };

const CAMPOS = [
  { nome: "nome", rotulo: "Nome da marca" },
  { nome: "cnpj", rotulo: "CNPJ" },
  { nome: "emailDoParceiro", rotulo: "E-mail do Parceiro", tipo: "email" },
] as const;

export function FormularioDeMarca() {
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

export function FormularioDeEdicao({ marcaId, dados }: { marcaId: string; dados: DadosDaMarca }) {
  const [estado, enviar, enviando] = useActionState(editar, { dados, erros: {} });
  return (
    <form action={enviar} className="formulario" noValidate>
      <input type="hidden" name="marcaId" value={marcaId} />
      <Campos campos={CAMPOS} dados={estado.dados} erros={estado.erros} />
      <p className={estilos.ajuda}>Trocar o e-mail do Parceiro passa o acesso para outra pessoa. A atual sai na hora.</p>
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Salvar"}
      </button>
      <p role="status">{estado.aviso}</p>
      <LinkDeAcesso link={estado.link} />
    </form>
  );
}

const CAMPOS_DA_LOJA = [
  { nome: "nome", rotulo: "Nome da loja" },
  { nome: "cidade", rotulo: "Cidade" },
] as const;

export function FormularioDeLoja({ marcaId, lojaId, dados }: { marcaId: string; lojaId: string; dados: DadosDaLoja }) {
  const [estado, enviar, enviando] = useActionState(salvarLoja, { dados, erros: {} });
  return (
    <form action={enviar} className="formulario" noValidate>
      <input type="hidden" name="marcaId" value={marcaId} />
      <input type="hidden" name="lojaId" value={lojaId} />
      <Campos campos={CAMPOS_DA_LOJA} dados={estado.dados} erros={estado.erros} />
      <p className={estilos.ajuda}>O código usado no caixa continua o mesmo.</p>
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Salvar"}
      </button>
      <p role="status">{estado.aviso}</p>
    </form>
  );
}

export function AcoesDaMarca({ marcaId, nome, ativa }: { marcaId: string; nome: string; ativa: boolean }) {
  const [estado, enviar, enviando] = useActionState(agir, null);
  const botao = (acao: string, rotulo: string) => (
    <button name="acao" value={acao} className="botao-de-texto" disabled={enviando} aria-label={`${rotulo}: ${nome}`}>
      {rotulo}
    </button>
  );
  return (
    <form action={enviar} className={estilos.acoes}>
      <input type="hidden" name="marcaId" value={marcaId} />
      <Link href={`/admin/marcas/${marcaId}`} className={`link ${estilos.editar}`} aria-label={`Editar: ${nome}`}>
        Editar
      </Link>
      {ativa && botao("convite", "Reenviar convite")}
      {ativa ? botao("inativar", "Inativar") : botao("reativar", "Reativar")}
      <span role="status" className={estado?.falhou ? "erro" : undefined}>
        {estado?.texto}
      </span>
      <LinkDeAcesso link={estado?.link} />
    </form>
  );
}
