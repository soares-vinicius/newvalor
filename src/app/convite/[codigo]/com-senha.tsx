"use client";

import { useActionState } from "react";
import { Campos } from "@/app/campos";
import { CAMPOS_DA_SENHA } from "@/app/senha";
import { criarSenha, criarSenhaComoFamiliar, type EstadoDoPrimeiroAcesso } from "./acoes";

const INICIO: EstadoDoPrimeiroAcesso = { dados: { documento: "", email: "", senha: "", repetida: "" }, erros: {} };

const campos = (familiar: boolean) =>
  [
    {
      nome: "documento",
      rotulo: familiar ? "CPF" : "CPF ou matrícula",
      ajuda: familiar
        ? "Só para cada pessoa ter uma conta. O número não fica guardado."
        : "Como está no cadastro da empresa.",
    },
    {
      nome: "email",
      rotulo: "Seu e-mail",
      tipo: "email",
      preenchimento: "email",
      ajuda: familiar
        ? "A empresa não o vê."
        : "Se a empresa cadastrou um e-mail para você, use o mesmo. Se não, pode ser pessoal. O RH vai ver este e-mail.",
    },
    ...CAMPOS_DA_SENHA,
  ] as const;

type Props = { convite: string; empresa: string; familiar?: boolean };

/** Primeiro acesso no site que não envia e-mail. */
export function PrimeiroAcesso({ convite, empresa, familiar = false }: Props) {
  const [estado, enviar, enviando] = useActionState((familiar ? criarSenhaComoFamiliar : criarSenha).bind(null, convite), INICIO);
  return (
    <form action={enviar} className="formulario" noValidate>
      <h1>Entrar no clube da {empresa}</h1>
      <p>
        {familiar
          ? `Alguém que trabalha na ${empresa} convidou você para usar os descontos. Crie sua senha para entrar.`
          : "O RH já cadastrou você. Confirme seus dados e crie sua senha para entrar."}
      </p>
      <Campos campos={campos(familiar)} dados={estado.dados} erros={estado.erros} />
      {familiar && (
        <label>
          {/* Depois do envio, o React volta a caixa para o estado com que ela nasceu. A chave a recria com o atual. */}
          <input key={String(estado.adulto)} type="checkbox" name="adulto" value="sim" defaultChecked={estado.adulto} /> Tenho 18 anos
          ou mais
        </label>
      )}
      <p role="status" className={estado.erro && "erro"}>
        {estado.erro}
      </p>
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Criar senha e entrar"}
      </button>
    </form>
  );
}
