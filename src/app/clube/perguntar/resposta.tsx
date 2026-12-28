import Link from "next/link";
import { formatarCentavos } from "@/comum/formatar";
import type { Filtro } from "@/ofertas/buscar";
import { nomeDaCategoria } from "@/ofertas/categorias";
import { ORDENS } from "@/ofertas/ordens";
import type { Achadas, Resposta as Dados } from "@/pergunta/responder";
import { CartaoDaOferta, resumirCidades } from "../cartao";
import cartao from "../cartao.module.css";
import { endereco, enderecoDoPedido } from "../endereco";
import estilos from "./perguntar.module.css";

export function Resposta({ resposta }: { resposta: Exclude<Dados, { tipo: "local" }> }) {
  switch (resposta.tipo) {
    case "promocoes":
      return <Promocoes {...resposta} />;
    case "economia":
      return (
        <p>
          Você já economizou <strong>{formatarCentavos(resposta.total)}</strong>.{" "}
          <Link href="/clube/cupons" className="link">
            Ver na carteira
          </Link>
        </p>
      );
    case "cupons":
      return (
        <p>
          {resposta.total === 0
            ? "Você não tem cupom para usar agora."
            : resposta.total === 1
              ? "Você tem 1 cupom para usar."
              : `Você tem ${resposta.total} cupons para usar.`}{" "}
          <Link href="/clube/cupons" className="link">
            Abrir a carteira
          </Link>
        </p>
      );
    case "ajuda":
      return (
        <p>
          Abra a promoção, confira as regras e toque em “Gerar cupom”. Depois, mostre o código a quem atende no caixa. Seus cupons
          ficam na{" "}
          <Link href="/clube/cupons" className="link">
            carteira
          </Link>
          .
        </p>
      );
    case "nada":
      return <p>Não entendi a pergunta. Diga o que procura, onde ou até quanto quer pagar, como nos exemplos.</p>;
  }
}

function Promocoes({ filtro, ofertas, total, semPreco, parecidas }: Extract<Dados, { tipo: "promocoes" }>) {
  return (
    <>
      <p>
        <strong>{total === 0 ? "Não achei nenhuma promoção." : `Achei ${contar(total)}.`}</strong> Procurei por: {descrever(filtro)}.
      </p>
      <Cartoes filtro={filtro} ofertas={ofertas} total={total} />
      {semPreco > 0 && (
        <p>
          {semPreco === 1 ? "Outra promoção atende ao pedido, mas não informa" : `Outras ${semPreco} promoções atendem ao pedido, mas não informam`}{" "}
          o preço.{" "}
          <Link href={endereco({ ...filtro, precoMaximo: undefined })} className="link">
            Ver sem o limite de preço
          </Link>
        </p>
      )}
      {parecidas && (
        <>
          <p>O mais parecido que achei: {descrever(parecidas.filtro)}.</p>
          <Cartoes {...parecidas} />
        </>
      )}
      {total === 0 && (
        <p>
          Sente falta de uma loja?{" "}
          <Link href={enderecoDoPedido({ nome: filtro.busca, cidade: filtro.cidade })} className="link">
            Quero esta loja aqui
          </Link>
        </p>
      )}
    </>
  );
}

function Cartoes({ filtro, ofertas, total }: Achadas) {
  if (total === 0) return null;
  return (
    <>
      <ul className={cartao.lista}>
        {ofertas.map((oferta) => (
          <CartaoDaOferta key={oferta.id} oferta={oferta} favoritar />
        ))}
      </ul>
      {total > ofertas.length && (
        <p>
          <Link href={endereco(filtro)} className={`botao botao-secundario ${estilos.todas}`}>
            Ver todas as {total.toLocaleString("pt-BR")}
          </Link>
        </p>
      )}
    </>
  );
}

const contar = (total: number) => (total === 1 ? "1 promoção" : `${total.toLocaleString("pt-BR")} promoções`);

/** Mostra o que foi entendido, para a pessoa perceber quando a leitura saiu errada. */
function descrever({ busca, marca, categoria, cidade, perto, precoMaximo, ordem }: Filtro): string {
  const partes = [
    busca && `“${busca}”`,
    categoria && nomeDaCategoria(categoria),
    marca && `loja ${marca}`,
    cidade && `em ${cidade}`,
    perto && `perto de você (${resumirCidades(perto)})`,
    precoMaximo && `até ${formatarCentavos(precoMaximo)}`,
  ].filter(Boolean);
  const primeiro = ORDENS.find(({ valor }) => valor === ordem)?.rotulo.toLowerCase();
  return `${partes.join(", ") || "todas as promoções"}${primeiro ? `, ${primeiro} primeiro` : ""}`;
}
