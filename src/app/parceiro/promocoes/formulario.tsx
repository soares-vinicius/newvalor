"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Campos } from "@/app/campos";
import type { Loja } from "@/lojas/lojas";
import { CATEGORIAS } from "@/ofertas/categorias";
import { LIMITES, type CamposDaOferta } from "@/ofertas/validar";
import type { EstadoDaPromocao } from "./envio";
import { EscolhaDaImagem, type ImagemEscolhida } from "./imagem";
import estilos from "./promocoes.module.css";

const VAZIO: CamposDaOferta = {
  titulo: "",
  descricao: "",
  naoValePara: "",
  categoria: "",
  desconto: "",
  validade: "",
  forma: "cupom",
  codigoPromocional: "",
  limiteTotal: "",
  limitePorPessoa: "1",
  imagemDescricao: "",
  etiquetas: "",
  publica: "",
  tituloBusca: "",
  descricaoBusca: "",
};

const DA_OFERTA = [
  { nome: "titulo", rotulo: "Nome da promoção" },
  {
    nome: "descricao",
    rotulo: "Descrição",
    ajuda: "Opcional. Conte o que está incluído.",
    tipo: "longo",
    maximo: LIMITES.descricao,
  },
  {
    nome: "naoValePara",
    rotulo: "Não vale para",
    ajuda: "Opcional. Aparece em destaque ao lado do botão. Exemplo: bebidas, sobremesas e feriados.",
    tipo: "longo",
    maximo: LIMITES.naoValePara,
  },
  { nome: "categoria", rotulo: "Categoria", opcoes: CATEGORIAS },
  { nome: "desconto", rotulo: "Desconto em %", teclado: "numeric" },
  { nome: "validade", rotulo: "Vale até o dia", tipo: "date" },
] as const;
const DO_CODIGO = [
  {
    nome: "codigoPromocional",
    rotulo: "Código promocional",
    ajuda: "O mesmo para todos, como VANTAE15. Só quem é do clube vê, depois de pegar.",
    maximo: 30,
  },
] as const;
const DO_TOTAL = [{ nome: "limiteTotal", rotulo: "Total de cupons", teclado: "numeric" }] as const;
const POR_PESSOA = [{ nome: "limitePorPessoa", rotulo: "Cupons por pessoa", teclado: "numeric" }] as const;
const DA_IMAGEM = [
  {
    nome: "imagemDescricao",
    rotulo: "O que a imagem mostra",
    ajuda: "Opcional. É lida em voz alta para quem não enxerga.",
    maximo: LIMITES.imagemDescricao,
  },
] as const;
const DAS_ETIQUETAS = [
  {
    nome: "etiquetas",
    rotulo: "Etiquetas",
    ajuda: `Opcional. Até ${LIMITES.etiquetas} palavras separadas por vírgula, como: pizza, família, fim de semana.`,
  },
] as const;
const DA_BUSCA = [
  {
    nome: "tituloBusca",
    rotulo: "Título para buscadores",
    ajuda: `Opcional, até ${LIMITES.tituloBusca} letras. Sem ele, usamos o nome da promoção e a marca.`,
    maximo: LIMITES.tituloBusca,
  },
  {
    nome: "descricaoBusca",
    rotulo: "Texto para buscadores",
    ajuda: `Opcional, até ${LIMITES.descricaoBusca} letras. Sem ele, usamos o começo da descrição.`,
    tipo: "longo",
    maximo: LIMITES.descricaoBusca,
  },
] as const;

export type PromocaoParaEditar = {
  ofertaId: string;
  campos: CamposDaOferta;
  lojas: string[];
  imagemId: string | null;
  /** Depois de aprovada, a forma de uso não muda. */
  aprovada: boolean;
};
type Props = {
  lojas: Loja[];
  editar?: PromocaoParaEditar;
  acao: (anterior: EstadoDaPromocao, formulario: FormData) => Promise<EstadoDaPromocao>;
  /** Texto do botão de enviar. */
  botao?: string;
};

export function FormularioDePromocao({ lojas, editar, acao, botao = "Enviar para aprovação" }: Props) {
  const [estado, enviar, enviando] = useActionState<EstadoDaPromocao, FormData>(acao, {
    campos: editar?.campos ?? VAZIO,
    // Com uma loja só, ela já vem marcada.
    lojas: editar?.lojas ?? (lojas.length === 1 ? [lojas[0]!.id] : []),
    erros: {},
    tentativa: 0,
  });
  const { campos, erros, tentativa } = estado;
  const [imagem, setImagem] = useState<ImagemEscolhida>(null);
  const [forma, setForma] = useState(campos.forma);
  const [publica, setPublica] = useState(campos.publica === "sim");

  // Cada grupo de campos leva o foco ao próprio erro; aqui, por último, ele vai para o primeiro da tela.
  const formulario = useRef<HTMLFormElement>(null);
  useEffect(() => {
    formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [erros]);

  const comImagem = (dados: FormData) => {
    if (imagem === "apagar") dados.set("semImagem", "sim");
    else if (imagem) dados.set("imagem", imagem, "imagem.jpg");
    enviar(dados);
  };
  // A chave remonta os campos: sem ela, a lista de categorias perderia a escolha depois de um erro.
  return (
    <form ref={formulario} action={comImagem} className="formulario" noValidate>
      {editar && <input type="hidden" name="ofertaId" value={editar.ofertaId} />}
      <div key={tentativa}>
        <Campos campos={DA_OFERTA} dados={campos} erros={erros} />
        <h2 className={estilos.parte}>Como a pessoa usa</h2>
        {editar?.aprovada ? (
          <>
            <input type="hidden" name="forma" value={forma} />
            <p>
              {forma === "codigo" ? "Código promocional da marca." : "Cupom do clube, com QR code."} Para mudar isso, crie outra
              promoção.
            </p>
          </>
        ) : (
          <fieldset className={estilos.escolhas} aria-describedby={erros.forma ? "erro-forma" : undefined}>
            <legend className={estilos.escondido}>Como a pessoa usa</legend>
            <label>
              <input type="radio" name="forma" value="cupom" checked={forma === "cupom"} onChange={() => setForma("cupom")} />
              <span>
                Cupom do clube, com QR code
                <small>Um código para cada pessoa. O caixa valida, e ele não funciona duas vezes.</small>
              </span>
            </label>
            <label>
              <input type="radio" name="forma" value="codigo" checked={forma === "codigo"} onChange={() => setForma("codigo")} />
              <span>
                Código promocional da sua marca
                <small>Você confere no seu caixa ou site. O uso não entra na economia que o clube mostra.</small>
              </span>
            </label>
            {erros.forma && (
              <p id="erro-forma" className="erro">
                {erros.forma}
              </p>
            )}
          </fieldset>
        )}
        <div hidden={forma !== "codigo"}>
          <Campos campos={DO_CODIGO} dados={campos} erros={erros} />
        </div>
        <Campos campos={DO_TOTAL} dados={campos} erros={erros} />
        <div hidden={forma === "codigo"}>
          <Campos campos={POR_PESSOA} dados={campos} erros={erros} />
        </div>
        <EscolhaDeLojas lojas={lojas} estado={estado} />
      </div>

      <h2 className={estilos.parte}>Imagem</h2>
      <EscolhaDaImagem atual={editar?.imagemId ?? null} escolhida={imagem} aoEscolher={setImagem} erro={erros.imagem} />
      <div key={`divulgacao-${tentativa}`}>
        <Campos campos={DA_IMAGEM} dados={campos} erros={erros} />
        <h2 className={estilos.parte}>Divulgação</h2>
        <Campos campos={DAS_ETIQUETAS} dados={campos} erros={erros} />
        <fieldset className={estilos.escolhas}>
          <legend className={estilos.escondido}>Quem pode ver</legend>
          <label>
            <input
              type="checkbox"
              name="publica"
              value="sim"
              checked={publica}
              onChange={(evento) => setPublica(evento.currentTarget.checked)}
            />
            <span>
              Abrir uma página para todos
              <small>Aparece em buscadores, como o Google, e pode ser compartilhada. Para usar, é preciso ser do clube.</small>
            </span>
          </label>
        </fieldset>
        <div hidden={!publica}>
          <Campos campos={DA_BUSCA} dados={campos} erros={erros} />
        </div>
      </div>
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : botao}
      </button>
      <p role="status" className="erro">
        {estado.falha}
      </p>
    </form>
  );
}

function EscolhaDeLojas({ lojas, estado: { lojas: marcadas, erros } }: { lojas: Loja[]; estado: EstadoDaPromocao }) {
  return (
    <fieldset className={estilos.escolhas} aria-describedby={erros.lojas ? "erro-lojas" : undefined}>
      <legend>Lojas que aceitam</legend>
      {lojas.map(({ id, nome, cidade }, posicao) => (
        <label key={id}>
          <input
            type="checkbox"
            name="lojas"
            value={id}
            defaultChecked={marcadas.includes(id)}
            aria-invalid={posicao === 0 && !!erros.lojas}
          />
          {nome}, {cidade}
        </label>
      ))}
      {erros.lojas && (
        <p id="erro-lojas" className="erro">
          {erros.lojas}
        </p>
      )}
    </fieldset>
  );
}
