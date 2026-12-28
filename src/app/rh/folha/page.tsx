import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { formatarDataEHora } from "@/comum/formatar";
import { variavel } from "@/config/ambiente";
import { buscarLigacao } from "@/folha/ligacao";
import { Copiar } from "../divulgar/formularios";
import estilos from "../divulgar/divulgar.module.css";
import totais from "../colaboradores/importar/importar.module.css";
import { Chave } from "./formulario";

export const metadata: Metadata = { title: "Ligação com a folha" };

const EXEMPLO = `email;cpf;situacao
nome@empresa.com.br;(CPF da pessoa);ativo
;(CPF de quem não tem e-mail);ativo
;(CPF de quem saiu);desligado`;

export default async function PaginaDaFolha() {
  const ligacao = await buscarLigacao(await exigirPapel("rh"));
  const endereco = new URL("/api/folha", variavel("SITE_URL")).href;
  const comando = `curl --data-binary @lista.csv -H "Content-Type: text/csv" -H "Authorization: Bearer CHAVE" "${endereco}?conferir=1"`;
  return (
    <Moldura papel="rh" atual="colaboradores" estreita>
      <h1>Ligação com a folha</h1>
      <p>O sistema de folha envia a lista sozinho, e você não precisa importar planilhas. Quem cuida da folha ou da TI configura o envio.</p>
      <div className={estilos.kit}>
        <section aria-labelledby="ultimo" className="cartao">
          <h2 id="ultimo">Último envio</h2>
          {!ligacao ? <p>A ligação está desligada.</p> : !ligacao.ultimo ? <p>Nenhuma lista chegou com a chave atual.</p> : <Ultimo {...ligacao.ultimo} />}
        </section>
        <section aria-labelledby="chave" className="cartao">
          <h2 id="chave">Chave da sua empresa</h2>
          <p>Quem tem a chave cadastra e desliga pessoas no seu lugar. Entregue só a quem configura o envio e não mande por e-mail nem WhatsApp.</p>
          <Chave ligada={!!ligacao} />
        </section>
        <section aria-labelledby="envio" className="cartao">
          <h2 id="envio">Como enviar</h2>
          <p>Um arquivo CSV, uma vez por dia, para este endereço:</p>
          <p className={estilos.endereco}>{endereco}</p>
          <Copiar texto={endereco} rotulo="Copiar endereço" secundario />
          <pre className={estilos.mensagem}>{EXEMPLO}</pre>
          <ul className={estilos.regras}>
            <li>Quem vem como “desligado” perde o acesso na hora.</li>
            <li>Quem não está no arquivo continua com acesso.</li>
            <li>Férias e afastamento contam como “ativo”.</li>
            <li>Quem foi desligado e voltou precisa ser reativado por você, na ficha da pessoa.</li>
          </ul>
          <details>
            <summary>Exemplo para a TI</summary>
            <p>Com “?conferir=1”, a resposta mostra o que mudaria, sem gravar. Tire esse trecho para valer.</p>
            <pre className={estilos.mensagem}>{comando}</pre>
          </details>
        </section>
      </div>
      <Link href="/rh/colaboradores" className="link">
        Ver colaboradores
      </Link>
    </Moldura>
  );
}

type Envio = { em: Date; novas: number; atualizadas: number; desligadas: number; comErro: number };

function Ultimo({ em, novas, atualizadas, desligadas, comErro }: Envio) {
  const linhas = [["Novas", novas], ["Atualizadas", atualizadas], ["Desligadas", desligadas], ["Linhas com erro", comErro]] as const;
  return (
    <>
      <p>{formatarDataEHora(em)}</p>
      <dl className={`${totais.totais} ${estilos.largo}`}>
        {linhas.map(([rotulo, total]) => (
          <div key={rotulo}>
            <dt>{rotulo}</dt>
            <dd>{total.toLocaleString("pt-BR")}</dd>
          </div>
        ))}
      </dl>
      {comErro > 0 && <p>A resposta do envio diz a linha e o motivo de cada erro. Peça-a a quem cuida da folha.</p>}
    </>
  );
}
