import type { Metadata } from "next";
import Link from "next/link";
import type { Papel } from "@/acesso/contexto";
import { exigirEntrada } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { buscarTroca } from "@/colaboradores/troca-de-email";
import { NOME_PRODUTO } from "@/config/produto";
import { buscarPerfil } from "@/perfil/perfil";
import { FormularioDoPerfil } from "./formulario";
import estilos from "./perfil.module.css";

export const metadata: Metadata = { title: "Meu perfil" };

const ACESSOS: Record<Papel, string> = {
  colaborador: "Funcionário",
  rh: "Empresa (RH)",
  parceiro: "Parceiro",
  admin: `Equipe ${NOME_PRODUTO}`,
};

export default async function PaginaDoPerfil() {
  const contexto = await exigirEntrada();
  const funcionario = contexto.papel === "colaborador";
  const [perfil, troca] = await Promise.all([buscarPerfil(contexto), funcionario ? buscarTroca(contexto) : null]);
  return (
    <Moldura papel={contexto.papel} atual="perfil" estreita>
      <h1>Meu perfil</h1>
      <div className={`cartao ${estilos.quadro}`}>
        <FormularioDoPerfil nome={perfil?.nome ?? ""} />
        <dl className={estilos.dados}>
          <dt>E-mail</dt>
          <dd>{perfil?.email}</dd>
          <dt>Tipo de acesso</dt>
          <dd>{ACESSOS[contexto.papel]}</dd>
          {perfil?.organizacao && (
            <>
              <dt>{contexto.papel === "parceiro" ? "Marca" : "Empresa"}</dt>
              <dd>{perfil.organizacao}</dd>
            </>
          )}
        </dl>
        {funcionario &&
          (troca ? (
            <p>
              O RH pediu para trocar seu e-mail.{" "}
              <Link href="/clube/email" className="link">
                Ver o pedido
              </Link>
            </p>
          ) : (
            <p className={estilos.nota}>Para trocar o e-mail, peça ao RH. A troca só vale depois que você confirmar.</p>
          ))}
      </div>
      {funcionario && (
        <Link href="/termos" className="link">
          Como usamos seus dados
        </Link>
      )}
    </Moldura>
  );
}
