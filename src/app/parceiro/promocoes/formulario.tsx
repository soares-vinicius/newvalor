"use client";

import { useActionState, useEffect, useRef } from "react";
import { Campos } from "@/app/campos";
import type { Loja } from "@/lojas/lojas";
import { CATEGORIAS } from "@/ofertas/categorias";
import type { CamposDaOferta } from "@/ofertas/validar";
import { enviar, type EstadoDaPromocao } from "./acoes";
import estilos from "./promocoes.module.css";

const VAZIO: CamposDaOferta = {
  titulo: "",
  categoria: "",
  desconto: "",
  validade: "",
  limiteTotal: "",
  limitePorPessoa: "1",
};

const CAMPOS = [
  { nome: "titulo", rotulo: "Nome da promoção" },
  { nome: "categoria", rotulo: "Categoria", opcoes: CATEGORIAS },
  { nome: "desconto", rotulo: "Desconto em %", teclado: "numeric" },
  { nome: "validade", rotulo: "Vale até o dia", tipo: "date" },
  { nome: "limiteTotal", rotulo: "Total de cupons", teclado: "numeric" },
  { nome: "limitePorPessoa", rotulo: "Cupons por pessoa", teclado: "numeric" },
] as const;

type Props = { lojas: Loja[]; corrigir?: { ofertaId: string; campos: CamposDaOferta; lojas: string[] } };

export function FormularioDePromocao({ lojas, corrigir }: Props) {
  const [estado, acao, enviando] = useActionState<EstadoDaPromocao, FormData>(enviar, {
    campos: corrigir?.campos ?? VAZIO,
    // Com uma loja só, ela já vem marcada.
    lojas: corrigir?.lojas ?? (lojas.length === 1 ? [lojas[0]!.id] : []),
    erros: {},
    tentativa: 0,
  });
  return (
    <form action={acao} className="formulario" noValidate>
      {corrigir && <input type="hidden" name="ofertaId" value={corrigir.ofertaId} />}
      {/* A chave remonta os campos: sem ela, a lista de categorias perderia a escolha depois de um erro. */}
      <div key={estado.tentativa}>
        <Campos campos={CAMPOS} dados={estado.campos} erros={estado.erros} />
        <EscolhaDeLojas lojas={lojas} estado={estado} />
      </div>
      <button className="botao" disabled={enviando}>
        {enviando ? "Aguarde…" : "Enviar para aprovação"}
      </button>
      <p role="status" className="erro">
        {estado.falha}
      </p>
    </form>
  );
}

function EscolhaDeLojas({ lojas, estado: { lojas: marcadas, erros } }: { lojas: Loja[]; estado: EstadoDaPromocao }) {
  const primeira = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (Object.keys(erros).join() === "lojas") primeira.current?.focus();
  }, [erros]);
  return (
    <fieldset className={estilos.lojas} aria-describedby={erros.lojas ? "erro-lojas" : undefined}>
      <legend>Lojas que aceitam o cupom</legend>
      {lojas.map(({ id, nome, cidade }, posicao) => (
        <label key={id}>
          <input
            ref={posicao === 0 ? primeira : undefined}
            type="checkbox"
            name="lojas"
            value={id}
            defaultChecked={marcadas.includes(id)}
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
