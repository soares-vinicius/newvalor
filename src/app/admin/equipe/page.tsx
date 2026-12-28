import type { Metadata } from "next";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { emDemonstracao } from "@/config/demonstracao";
import { entradaPorSenha } from "@/config/entrada";
import { listarEquipe } from "@/equipe/equipe";
import estilos from "../admin.module.css";
import { FormularioDeAcesso, FormularioDoLink, ListaDaEquipe } from "./equipe";

export const metadata: Metadata = { title: "Equipe" };

export default async function PaginaDaEquipe() {
  const pessoas = await listarEquipe(await exigirPapel("admin"));
  const demonstracao = emDemonstracao();
  return (
    <Moldura papel="admin" atual="equipe">
      <div className="colunas">
        <section className="cartao">
          <h1>Equipe</h1>
          <p className={estilos.ajuda}>
            Quem tem acesso de Admin edita empresas, marcas, lojas e promoções, e pode chamar outras pessoas.
          </p>
          {demonstracao ? (
            <p>Este é o site de demonstração, aberto a qualquer visita. Por isso, aqui a equipe não muda.</p>
          ) : (
            <FormularioDeAcesso />
          )}
        </section>
        {entradaPorSenha() && !demonstracao && (
          <section className="cartao">
            <h2>Alguém esqueceu a senha?</h2>
            <p className={estilos.ajuda}>
              Confirme antes que é a própria pessoa: quem abrir o link entra na conta dela. Serve para funcionário, RH, Parceiro e
              equipe. A senha atual só deixa de valer quando a nova for criada.
            </p>
            <FormularioDoLink />
          </section>
        )}
        <section>
          <h2>Pessoas com acesso</h2>
          <ListaDaEquipe pessoas={pessoas} podeMudar={!demonstracao} />
        </section>
      </div>
    </Moldura>
  );
}
