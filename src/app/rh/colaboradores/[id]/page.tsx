import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { buscarFicha } from "@/colaboradores/ficha";
import { formatarCpf } from "@/colaboradores/cpf";
import { formatarDataEHora } from "@/comum/formatar";
import { buscarPerfilDaPessoa, type PerfilParaORh } from "@/perfil/para-o-rh";
import { formatarCep, formatarTelefone } from "@/perfil/validar";
import estilos from "../colaboradores.module.css";
import { CpfDaPessoa, Desligamento, EmailDaPessoa, RefazerEntrada, ValidacaoDoPerfil } from "./formularios";

export const metadata: Metadata = { title: "Ficha do colaborador" };

type Props = { params: Promise<{ id: string }> };

export default async function PaginaDaFicha({ params }: Props) {
  const contexto = await exigirPapel("rh");
  const { id } = await params;
  const [ficha, perfil] = await Promise.all([buscarFicha(contexto, id), buscarPerfilDaPessoa(contexto, id)]);
  if (!ficha) notFound();
  return (
    <Moldura papel="rh" atual="colaboradores" estreita>
      <h1>{perfil?.dados.nome || ficha.email || "Pessoa sem e-mail"}</h1>
      {perfil?.dados.nome && <p>{ficha.email}</p>}
      {ficha.matricula && <p>Matrícula: {ficha.matricula}</p>}
      <div className={estilos.ficha}>
        <section aria-labelledby="acesso" className="cartao">
          <h2 id="acesso">Acesso</h2>
          <Desligamento ficha={ficha} />
        </section>
        {!ficha.desligada && (
          <>
            <section aria-labelledby="perfil-da-pessoa" className="cartao">
              <h2 id="perfil-da-pessoa">Dados do perfil</h2>
              {perfil ? <DadosDaPessoa id={ficha.id} perfil={perfil} /> : <p>Nenhum dado para mostrar. É a própria pessoa quem preenche, se quiser.</p>}
            </section>
            <section aria-labelledby="cpf-da-pessoa" className="cartao">
              <h2 id="cpf-da-pessoa">Validar o CPF</h2>
              <p>Digite o número do documento para saber se é o mesmo que o RH cadastrou.</p>
              <CpfDaPessoa id={ficha.id} />
            </section>
            <section aria-labelledby="email-da-pessoa" className="cartao">
              <h2 id="email-da-pessoa">{ficha.email ? "Corrigir o e-mail" : "Informar o e-mail"}</h2>
              {ficha.email ? (
                <p>A pessoa precisa entrar com o e-mail atual e confirmar a troca.</p>
              ) : (
                <p>
                  Ela informa o próprio e-mail quando entrar pelo{" "}
                  <Link href="/rh/divulgar" className="link">
                    convite da empresa
                  </Link>
                  . Se preferir, informe aqui.
                </p>
              )}
              <EmailDaPessoa ficha={ficha} />
            </section>
            {ficha.peloConvite && (
              <section aria-labelledby="entrada-da-pessoa" className="cartao">
                <h2 id="entrada-da-pessoa">Refazer a entrada</h2>
                <p>
                  Esta pessoa entrou pelo convite e escreveu o próprio e-mail. Se o e-mail não é dela, ou se ela o perdeu,
                  refaça a entrada: a conta atual acaba na hora, com o perfil, os favoritos e os cupons não usados, e ela
                  entra de novo pelo convite.
                </p>
                <RefazerEntrada id={ficha.id} />
              </section>
            )}
          </>
        )}
      </div>
      <Link href="/rh/colaboradores" className="link">
        Ver colaboradores
      </Link>
    </Moldura>
  );
}

function DadosDaPessoa({ id, perfil }: { id: string; perfil: PerfilParaORh }) {
  const { nome, telefone, cep, rua, numero, complemento, bairro, cidade, uf } = perfil.dados;
  const endereco = [
    [rua, numero, complemento].filter(Boolean).join(", "),
    bairro,
    [cidade, uf].filter(Boolean).join(" - "),
    cep && `CEP ${formatarCep(cep)}`,
  ].filter(Boolean);
  return (
    <>
      <p>A pessoa preencheu estes dados, e só ela pode mudar.</p>
      <dl className={estilos.dados}>
        {perfil.foto && (
          <div>
            <dt>Foto</dt>
            <dd>
              <Image
                className={estilos.foto}
                src={`data:image/jpeg;base64,${perfil.foto.toString("base64")}`}
                alt={`Foto de ${nome || "perfil"}`}
                width={96}
                height={96}
                unoptimized
              />
            </dd>
          </div>
        )}
        <div>
          <dt>Nome</dt>
          <dd>{nome || VAZIO}</dd>
        </div>
        <div>
          <dt>CPF</dt>
          <dd>{perfil.cpf ? formatarCpf(perfil.cpf) : VAZIO}</dd>
          {perfil.cpf && (
            <dd className={perfil.cpfConfere ? undefined : "erro"}>
              {perfil.cpfConfere ? "Igual ao do cadastro" : "Diferente do que está no cadastro"}
            </dd>
          )}
        </div>
        <div>
          <dt>Telefone</dt>
          <dd>{telefone ? formatarTelefone(telefone) : VAZIO}</dd>
        </div>
        <div>
          <dt>Endereço</dt>
          {endereco.length ? endereco.map((linha) => <dd key={linha}>{linha}</dd>) : <dd>{VAZIO}</dd>}
        </div>
      </dl>
      <ValidacaoDoPerfil
        id={id}
        lido={perfil.lido}
        conferidoEm={perfil.conferidoEm && formatarDataEHora(perfil.conferidoEm)}
      />
    </>
  );
}

const VAZIO = "Não informado";
