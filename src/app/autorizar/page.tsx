import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { exigirPessoaDeEmpresa } from "@/acesso/exigir";
import { obterSessao } from "@/acesso/sessao";
import { Moldura } from "@/app/moldura";
import { pedidoDeAutorizacao } from "@/assistente/continuar";
import { permitidas } from "@/assistente/permissoes";
import { NOME_PRODUTO } from "@/config/produto";
import { obterAutenticacao } from "@/entrada/autenticacao";
import { decidir } from "./acoes";
import estilos from "./autorizar.module.css";

export const metadata: Metadata = { title: "Autorizar assistente" };

type Endereco = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PaginaDeAutorizacao({ searchParams }: Endereco) {
  const cabecalhos = await headers();
  const atual = await obterSessao(cabecalhos);
  if (atual?.papel === "admin" || atual?.papel === "parceiro") {
    return (
      <Aviso titulo="Este perfil não usa assistente">
        Só o RH e os funcionários podem ligar um assistente. Toque em “Sair” e comece de novo no assistente.
      </Aviso>
    );
  }
  const contexto = await exigirPessoaDeEmpresa();

  const pedido = pedidoDeAutorizacao(await searchParams);
  const parametros = new URLSearchParams(pedido);
  const autenticacao = obterAutenticacao();
  // Antes de mostrar qualquer coisa: um endereço alterado poderia exibir um destino falso.
  const { secret } = await autenticacao.$context;
  const autentico = !!pedido && (await verifyOAuthQueryParams(pedido, secret).catch(() => false));
  const assistente = autentico
    ? await autenticacao.api
        .getOAuthClientPublic({ query: { client_id: parametros.get("client_id") ?? "" }, headers: cabecalhos })
        .catch(() => null)
    : null;
  if (!assistente) {
    return <Aviso titulo="Pedido inválido">Este pedido não existe ou já venceu. Comece de novo no assistente.</Aviso>;
  }

  const permissoes = permitidas(contexto.papel, parametros.get("scope"));
  if (!permissoes.length) {
    return <Aviso titulo="Nada para autorizar">O assistente pediu dados que o seu perfil não pode ver.</Aviso>;
  }
  return (
    <Moldura estreita>
      <div className={`cartao ${estilos.texto}`}>
        <h1>Autorizar o assistente?</h1>
        <p>
          <strong>{assistente.client_name}</strong> quer consultar a {NOME_PRODUTO} em seu nome.
        </p>
        <dl className={estilos.origem}>
          <dt>Site que identifica o assistente</dt>
          <dd>{sitioDe(parametros.get("client_id"))}</dd>
          <dt>Para onde a resposta vai</dt>
          <dd>{sitioDe(parametros.get("redirect_uri"))}</dd>
        </dl>
        <h2>Ele poderá</h2>
        <ul>
          {permissoes.map(({ valor, texto }) => (
            <li key={valor}>{texto}</li>
          ))}
        </ul>
        <p>
          Ele não vê CPF, e-mail nem cupons, e não altera nada. O acesso vale por 1 hora; depois, o assistente precisa pedir
          de novo. Autorize só se foi você que começou este pedido.
        </p>
        <form action={decidir} className={estilos.escolha}>
          <input type="hidden" name="pedido" value={pedido} />
          <button name="decisao" value="autorizar" className="botao">
            Autorizar
          </button>
          <button name="decisao" value="recusar" className="botao-de-texto">
            Não autorizar
          </button>
        </form>
      </div>
    </Moldura>
  );
}

/** O nome vem do próprio assistente e pode enganar; o endereço, não. */
function sitioDe(endereco: string | null): string {
  if (!endereco || !URL.canParse(endereco)) return "Não informado";
  const { host, protocol } = new URL(endereco);
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:|$)/.test(host)) return "Um programa neste computador";
  return host && protocol.startsWith("http") ? host : `Um aplicativo neste aparelho (${protocol})`;
}

function Aviso({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <Moldura estreita>
      <div className={`cartao ${estilos.texto}`}>
        <h1>{titulo}</h1>
        <p>{children}</p>
      </div>
    </Moldura>
  );
}
