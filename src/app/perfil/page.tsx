import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Papel } from "@/acesso/contexto";
import { exigirEntrada } from "@/acesso/exigir";
import { sairComoFamiliar } from "@/app/clube/familiares/acoes";
import { Moldura } from "@/app/moldura";
import { buscarTroca } from "@/colaboradores/troca-de-email";
import { formatarDataEHora } from "@/comum/formatar";
import { emDemonstracao } from "@/config/demonstracao";
import { entradaPorSenha } from "@/config/entrada";
import { NOME_PRODUTO } from "@/config/produto";
import { formatarCnpj } from "@/empresas/cnpj";
import { buscarPerfil, usaCpf } from "@/perfil/perfil";
import { formatarCep, formatarTelefone } from "@/perfil/validar";
import { FormularioDoCpf } from "./cpf";
import { FormularioDoEmail } from "./email";
import { FormularioDosDados } from "./formulario";
import { FotoDoPerfil } from "./foto";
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
  const familiar = funcionario && contexto.familiar === true;
  const [perfil, troca] = await Promise.all([buscarPerfil(contexto), funcionario ? buscarTroca(contexto) : null]);
  if (!perfil) redirect("/entrar");
  const { dados, email, organizacao, cnpj, finalDoCpf, foto, conferidoEm } = perfil;
  return (
    <Moldura papel={contexto.papel} atual="perfil" estreita>
      <h1>Meu perfil</h1>
      <p>Tudo aqui é opcional. Para apagar um dado, deixe em branco e salve.</p>
      {familiar && <p>Só você vê o que preencher aqui. Nem a empresa nem quem convidou você têm acesso.</p>}
      {funcionario && !familiar && (
        <p>
          O RH da sua empresa vê o que você preencher aqui, com o CPF inteiro.
          {conferidoEm && ` Ele validou seus dados em ${formatarDataEHora(conferidoEm)}.`}
        </p>
      )}

      <section className={`cartao ${estilos.quadro}`} aria-labelledby="acesso">
        <h2 id="acesso">Seu acesso</h2>
        <dl className={estilos.dados}>
          <dt>E-mail</dt>
          <dd>{email}</dd>
          <dt>Tipo de acesso</dt>
          <dd>{familiar ? "Familiar de funcionário" : ACESSOS[contexto.papel]}</dd>
          {organizacao && (
            <>
              <dt>{contexto.papel === "parceiro" ? "Marca" : "Empresa"}</dt>
              <dd>{organizacao}</dd>
            </>
          )}
          {cnpj && (
            <>
              <dt>{contexto.papel === "parceiro" ? "CNPJ da marca" : "CNPJ da empresa"}</dt>
              <dd>{formatarCnpj(cnpj)}</dd>
            </>
          )}
        </dl>
      </section>

      <section className={`cartao ${estilos.quadro}`} aria-labelledby="titulo-foto">
        <h2 id="titulo-foto">Foto</h2>
        <FotoDoPerfil foto={foto && `data:image/jpeg;base64,${foto.toString("base64")}`} />
      </section>

      <section className={`cartao ${estilos.quadro}`} aria-labelledby="titulo-dados">
        <h2 id="titulo-dados">Nome, telefone e endereço</h2>
        <FormularioDosDados
          dados={{ ...dados, telefone: formatarTelefone(dados.telefone), cep: formatarCep(dados.cep) }}
        />
      </section>

      {usaCpf(contexto.papel) && (
        <section className={`cartao ${estilos.quadro}`} aria-labelledby="titulo-cpf">
          <h2 id="titulo-cpf">CPF</h2>
          <p className={estilos.nota}>
            Fica guardado cifrado, e esta tela mostra só os dois últimos números.
            {funcionario && !familiar && " O RH vê o número inteiro. Mudar aqui não muda o CPF que ele cadastrou."}
          </p>
          <FormularioDoCpf final={finalDoCpf} />
        </section>
      )}

      <section className={`cartao ${estilos.quadro}`} aria-labelledby="titulo-email">
        <h2 id="titulo-email">Trocar e-mail</h2>
        {troca && (
          <p>
            O RH pediu para trocar seu e-mail.{" "}
            <Link href="/clube/email" className="link">
              Ver o pedido
            </Link>
          </p>
        )}
        {emDemonstracao() ? (
          <p className={estilos.nota}>
            Fica desligado na demonstração, porque todas as visitas usam a mesma conta e nenhum e-mail é enviado.
          </p>
        ) : entradaPorSenha() ? (
          <p className={estilos.nota}>A troca fica desligada enquanto o site não envia e-mails.</p>
        ) : (
          <>
            <p className={estilos.nota}>
              Enviamos um código ao e-mail atual e outro ao novo. Depois da troca, você entra de novo.
              {funcionario && !familiar && " O RH verá o e-mail novo."}
            </p>
            <FormularioDoEmail />
          </>
        )}
      </section>
      {familiar && (
        <section className={`cartao ${estilos.quadro}`} aria-labelledby="titulo-sair">
          <h2 id="titulo-sair">Deixar o clube</h2>
          <p className={estilos.nota}>
            Sua conta e seu perfil são apagados agora, e os cupons não usados são cancelados. Para voltar, você precisa de um convite novo.
          </p>
          <form action={sairComoFamiliar} className="formulario">
            <label>
              <input type="checkbox" name="certeza" value="sim" required /> Entendi que minha conta acaba agora
            </label>
            <button className="botao botao-secundario">Deixar o clube</button>
          </form>
        </section>
      )}
      {funcionario && (
        <ul className={estilos.atalhos}>
          {!familiar && (
            <li>
              <Link href="/clube/familiares" className="link">
                Convidar familiares
              </Link>
            </li>
          )}
          <li>
            <Link href="/assistente" className="link">
              Ligar um assistente de IA
            </Link>
          </li>
          <li>
            <Link href="/termos" className="link">
              Como usamos seus dados
            </Link>
          </li>
        </ul>
      )}
    </Moldura>
  );
}
