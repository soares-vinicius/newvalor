import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { obterSessao } from "@/acesso/sessao";
import { continuarAutorizacao, pedidoDeAutorizacao } from "@/assistente/continuar";
import { Logo } from "@/app/logo";
import { emDemonstracao } from "@/config/demonstracao";
import { entradaPorSenha } from "@/config/entrada";
import { SLOGAN } from "@/config/produto";
import { EntradaComSenha } from "./com-senha";
import { EscolhaDePerfil } from "./demonstracao";
import estilos from "./entrar.module.css";
import { FormularioDeEntrada } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

const PASSOS = [
  { titulo: "Descobrir", texto: "Veja as ofertas perto de você." },
  { titulo: "Ativar", texto: "Pegue o cupom com um toque." },
  { titulo: "Economizar", texto: "Mostre o código na loja e pague menos." },
];

/** Os motivos vêm de src/app/api/login-da-empresa. */
const FALHAS_DO_LOGIN: Record<string, string | undefined> = {
  "nao-concluido": "O login da empresa não foi concluído. Tente de novo.",
  "sem-cadastro": "O login da empresa deu certo, mas este e-mail não está na lista do clube. Fale com o RH.",
};

type Endereco = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PaginaDeEntrada({ searchParams }: Endereco) {
  const parametros = await searchParams;
  const autorizacao = pedidoDeAutorizacao(parametros);
  const falha = FALHAS_DO_LOGIN[String(parametros.empresa)];
  if (await obterSessao(await headers())) redirect(continuarAutorizacao(autorizacao) ?? "/inicio");
  return (
    <div className={estilos.pagina}>
      <header className={estilos.lateral}>
        <Link href="/">
          <Logo sobreAzul />
        </Link>
        <div>
          <p>{SLOGAN}</p>
          <ol className={estilos.passos}>
            {PASSOS.map(({ titulo, texto }) => (
              <li key={titulo}>
                <strong>{titulo}</strong> <span>{texto}</span>
              </li>
            ))}
          </ol>
        </div>
      </header>
      <main className={estilos.conteudo}>
        {autorizacao && <p>Um assistente de IA pediu acesso. Entre para ver o pedido e decidir.</p>}
        {emDemonstracao() ? (
          <EscolhaDePerfil autorizacao={autorizacao} />
        ) : entradaPorSenha() ? (
          <EntradaComSenha autorizacao={autorizacao} falha={falha} />
        ) : (
          <FormularioDeEntrada autorizacao={autorizacao} falha={falha} />
        )}
      </main>
    </div>
  );
}
