import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Copiar } from "@/app/copiar";
import { Moldura } from "@/app/moldura";
import { formatarDataEHora } from "@/comum/formatar";
import { entradaPorSenha } from "@/config/entrada";
import { buscarDivulgacao } from "@/divulgacao/divulgacao";
import { mensagemDoWhatsApp } from "@/divulgacao/textos";
import estilos from "./divulgar.module.css";
import { Convite, Lembrete } from "./formularios";

export const metadata: Metadata = { title: "Divulgar o clube" };

export default async function PaginaDeDivulgacao() {
  const divulgacao = await buscarDivulgacao(await exigirPapel("rh"));
  const { conviteLigado, endereco, proximoLembrete } = divulgacao;
  const comSenha = entradaPorSenha();
  const mensagem = mensagemDoWhatsApp(divulgacao);
  return (
    <Moldura papel="rh" atual="colaboradores" estreita>
      <h1>Divulgar o clube</h1>
      <div className={estilos.kit}>
        <section aria-labelledby="convite" className="cartao">
          <h2 id="convite">{comSenha ? "Convite para o primeiro acesso" : "Convite para quem não tem e-mail da empresa"}</h2>
          {comSenha ? (
            <p>
              A pessoa abre o endereço ou lê o QR code, confirma o CPF ou a matrícula e cria a própria senha. Só entra quem você
              cadastrou. O convite precisa estar ligado.
            </p>
          ) : (
            <p>
              A pessoa abre o endereço ou lê o QR code, confirma o CPF e usa um e-mail dela. Só entra quem você cadastrou, com o
              e-mail em branco.
            </p>
          )}
          <Convite ligado={conviteLigado} endereco={endereco} />
        </section>
        <section aria-labelledby="cartaz" className="cartao">
          <h2 id="cartaz">Cartaz com QR code</h2>
          <p>
            Uma folha A4 para o mural, o refeitório ou o vestiário.{" "}
            {conviteLigado ? "O QR code leva ao convite." : "O QR code leva à entrada. Para levar ao convite, ligue-o antes."}
          </p>
          <Link href="/rh/divulgar/cartaz" className="botao">
            Ver e imprimir
          </Link>
        </section>
        <section aria-labelledby="mensagem" className="cartao">
          <h2 id="mensagem">Mensagem para o WhatsApp</h2>
          <p className={estilos.mensagem}>{mensagem}</p>
          <div className={estilos.botoes}>
            <a href={`https://wa.me/?text=${encodeURIComponent(mensagem)}`} target="_blank" rel="noreferrer" className="botao">
              Abrir no WhatsApp
            </a>
            <Copiar texto={mensagem} rotulo="Copiar mensagem" secundario />
          </div>
        </section>
        {!comSenha && (
          <section aria-labelledby="lembrete" className="cartao">
            <h2 id="lembrete">Lembrete por e-mail</h2>
            <p>
              Vai só para quem ainda não ativou a conta e tem e-mail cadastrado, no máximo uma vez por semana. Para proteger a
              equipe, você não vê quem recebeu nem quantas pessoas foram.
            </p>
            <Lembrete proximo={proximoLembrete && formatarDataEHora(proximoLembrete)} />
          </section>
        )}
      </div>
      <Link href="/rh/colaboradores" className="link">
        Ver colaboradores
      </Link>
    </Moldura>
  );
}
