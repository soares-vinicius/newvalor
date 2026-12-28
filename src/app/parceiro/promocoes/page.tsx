import type { Metadata } from "next";
import Link from "next/link";
import { exigirPapel } from "@/acesso/exigir";
import { Moldura } from "@/app/moldura";
import { ResumoDaPromocao } from "@/app/resumo-da-promocao";
import { listarOfertas, type OfertaDoParceiro } from "@/ofertas/ofertas";
import { enderecoPublico } from "@/ofertas/endereco";
import { BotaoDaPromocao } from "./botao";
import estilos from "./promocoes.module.css";

export const metadata: Metadata = { title: "Promoções" };

const SITUACOES: Record<OfertaDoParceiro["situacao"], string> = {
  em_analise: "Em análise pela nossa equipe",
  devolvida: "Devolvida para correção",
  publicada: "No ar",
  pausada: "Pausada",
  encerrada: "Encerrada",
};

const estaSuspensa = ({ suspensa, vencida, situacao }: OfertaDoParceiro) => suspensa && !vencida && situacao !== "encerrada";

function situacaoNaTela(oferta: OfertaDoParceiro): string {
  if (oferta.vencida && oferta.situacao !== "devolvida") return "Vencida";
  return estaSuspensa(oferta) ? "Fora do ar para conferência" : SITUACOES[oferta.situacao];
}

export default async function PaginaDePromocoes() {
  const ofertas = await listarOfertas(await exigirPapel("parceiro"));
  return (
    <Moldura papel="parceiro" atual="promocoes">
      <div className={estilos.topo}>
        <h1>Suas promoções</h1>
          <Link href="/parceiro/promocoes/nova" className="botao">
            Criar promoção
          </Link>
      </div>
      {ofertas.length === 0 && <p>Nenhuma promoção ainda.</p>}
      <ul className={`cartoes ${estilos.lista}`}>
        {ofertas.map((oferta) => (
          <li key={oferta.id} className="cartao">
            <h2>{oferta.titulo}</h2>
            <p>
              <span className={situacaoNaTela(oferta) === SITUACOES.publicada ? "etiqueta etiqueta-ativa" : "etiqueta"}>
                {situacaoNaTela(oferta)}
              </span>
            </p>
            {estaSuspensa(oferta) && (
              <p>
                Pessoas avisaram que lojas recusaram o cupom. Nossa equipe vai conferir com você e colocar a promoção de volta.
                Confira se os atendentes conhecem a regra.
              </p>
            )}
            {oferta.edicao && (
              <p>
                <strong>
                  {oferta.edicao.situacao === "devolvida"
                    ? "Sua mudança foi devolvida para correção."
                    : "Sua mudança está em análise pela nossa equipe."}
                </strong>{" "}
                Até lá, vale o que aparece aqui.
              </p>
            )}
            {(oferta.edicao?.motivo ?? oferta.motivo) && (
              <p className={estilos.motivo}>{oferta.edicao?.motivo ?? oferta.motivo}</p>
            )}
            <ResumoDaPromocao oferta={oferta} />
            <Acoes oferta={oferta} />
          </li>
        ))}
      </ul>
    </Moldura>
  );
}

function Acoes({ oferta }: { oferta: OfertaDoParceiro }) {
  const { id, titulo, situacao, vencida, publica, edicao } = oferta;
  const devolvida = situacao === "devolvida" || edicao?.situacao === "devolvida";
  const rotulo = devolvida ? "Corrigir e reenviar" : "Editar";
  return (
    <div className={estilos.acoes}>
      {situacao !== "encerrada" && (
        <Link href={`/parceiro/promocoes/${id}`} className={`link ${estilos.editar}`} aria-label={`${rotulo}: ${titulo}`}>
          {rotulo}
        </Link>
      )}
      {!vencida && (situacao === "publicada" || situacao === "pausada") && (
        <BotaoDaPromocao ofertaId={id} titulo={titulo} acao={situacao === "pausada" ? "retomar" : "pausar"} />
      )}
      {edicao && <BotaoDaPromocao ofertaId={id} titulo={titulo} acao="descartar" />}
      {publica && situacao === "publicada" && !vencida && !oferta.suspensa && (
        <Link href={enderecoPublico(oferta)} className={`link ${estilos.editar}`} aria-label={`Ver página pública: ${titulo}`}>
          Ver página pública
        </Link>
      )}
    </div>
  );
}
