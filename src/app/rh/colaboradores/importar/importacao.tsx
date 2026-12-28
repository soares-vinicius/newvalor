"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { ResultadoDaImportacao, Resumo } from "@/colaboradores/importar";
import { TAMANHO_MAXIMO } from "@/colaboradores/limites";
import { conferir, importar } from "./acoes";
import estilos from "./importar.module.css";

const ERROS_NA_TELA = 100;

type Etapa =
  | { nome: "escolha"; erro?: string }
  | { nome: "previa"; arquivo: File; resumo: Resumo }
  | { nome: "pronto"; resumo: Resumo };

const pessoas = (quantidade: number) =>
  `${quantidade.toLocaleString("pt-BR")} ${quantidade === 1 ? "pessoa" : "pessoas"}`;

async function enviar(
  acao: (formulario: FormData) => Promise<ResultadoDaImportacao>,
  arquivo: File,
): Promise<ResultadoDaImportacao> {
  const formulario = new FormData();
  formulario.set("arquivo", arquivo);
  try {
    return await acao(formulario);
  } catch {
    return { ok: false, motivo: "Não foi possível ler o arquivo. Escolha-o de novo e tente outra vez." };
  }
}

export function Importacao() {
  const [etapa, setEtapa] = useState<Etapa>({ nome: "escolha" });
  const [ocupado, iniciar] = useTransition();
  const campo = useRef<HTMLInputElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);

  // O conteúdo muda por inteiro a cada etapa; o foco acompanha para quem usa teclado ou leitor de tela.
  useEffect(() => {
    if (etapa.nome !== "escolha") titulo.current?.focus();
    else if (etapa.erro) campo.current?.focus();
  }, [etapa]);

  const aoConferir = () => {
    const arquivo = campo.current?.files?.[0];
    if (!arquivo) return setEtapa({ nome: "escolha", erro: "Escolha um arquivo." });
    if (arquivo.size > TAMANHO_MAXIMO) {
      return setEtapa({ nome: "escolha", erro: "O arquivo passa de 900 KB. Divida a lista em partes menores." });
    }
    iniciar(async () => {
      const resultado = await enviar(conferir, arquivo);
      setEtapa(
        resultado.ok
          ? { nome: "previa", arquivo, resumo: resultado.resumo }
          : { nome: "escolha", erro: resultado.motivo },
      );
    });
  };

  const aoImportar = (arquivo: File) =>
    iniciar(async () => {
      const resultado = await enviar(importar, arquivo);
      setEtapa(
        resultado.ok ? { nome: "pronto", resumo: resultado.resumo } : { nome: "escolha", erro: resultado.motivo },
      );
    });

  if (etapa.nome === "escolha") {
    return (
      <form
        className="formulario"
        noValidate
        onSubmit={(evento) => {
          evento.preventDefault();
          aoConferir();
        }}
      >
        <div>
          <label htmlFor="arquivo">Arquivo CSV</label>
          <input
            ref={campo}
            id="arquivo"
            type="file"
            accept=".csv,text/csv"
            aria-invalid={!!etapa.erro}
            aria-describedby={etapa.erro ? "erro-arquivo" : undefined}
          />
          {etapa.erro && (
            <p id="erro-arquivo" className="erro">
              {etapa.erro}
            </p>
          )}
        </div>
        <button className="botao" disabled={ocupado}>
          {ocupado ? "Conferindo…" : "Conferir arquivo"}
        </button>
      </form>
    );
  }

  const { resumo } = etapa;
  const aGravar = resumo.novas + resumo.atualizadas + resumo.aConfirmar;
  const haMudanca = aGravar > 0 || resumo.matriculas > 0;
  const recomecar = () => setEtapa({ nome: "escolha" });

  if (etapa.nome === "pronto") {
    return (
      <section className={estilos.resultado}>
        <h2 ref={titulo} tabIndex={-1}>
          Importação concluída
        </h2>
        <Totais resumo={resumo} />
        <button className="botao" onClick={recomecar}>
          Importar outro arquivo
        </button>
      </section>
    );
  }

  return (
    <section className={estilos.resultado}>
      <h2 ref={titulo} tabIndex={-1}>
        Confira antes de importar
      </h2>
      <p className={estilos.arquivo}>{etapa.arquivo.name}</p>
      <Totais resumo={resumo} />
      {resumo.aConfirmar > 0 && (
        <p>Quem já tem acesso só muda de e-mail depois de entrar com o atual e confirmar.</p>
      )}
      {resumo.colunasIgnoradas > 0 && <p>As outras colunas do arquivo foram ignoradas e não serão guardadas.</p>}
      {resumo.comErro.length > 0 && <Erros resumo={resumo} />}
      {haMudanca ? (
        <button className="botao" disabled={ocupado} onClick={() => aoImportar(etapa.arquivo)}>
          {ocupado ? "Importando…" : aGravar > 0 ? `Importar ${pessoas(aGravar)}` : "Gravar as matrículas"}
        </button>
      ) : (
        <p>Não há nada para importar.</p>
      )}
      <button className="botao-de-texto" disabled={ocupado} onClick={recomecar}>
        Escolher outro arquivo
      </button>
    </section>
  );
}

function Totais({ resumo }: { resumo: Resumo }) {
  const totais = [
    ["Novas", resumo.novas],
    ["Novas sem e-mail", resumo.semEmail],
    ["Com acesso criado", resumo.atualizadas],
    ["E-mail a confirmar", resumo.aConfirmar],
    ["Matrículas a gravar", resumo.matriculas],
    ["Sem mudança", resumo.semMudanca],
    ["Linhas com erro", resumo.comErro.length],
  ] as const;
  return (
    <dl className={estilos.totais}>
      {totais.map(([rotulo, total]) => (
        <div key={rotulo}>
          <dt>{rotulo}</dt>
          <dd>{total.toLocaleString("pt-BR")}</dd>
        </div>
      ))}
    </dl>
  );
}

function Erros({ resumo }: { resumo: Resumo }) {
  const restantes = resumo.comErro.length - ERROS_NA_TELA;
  return (
    <>
      <h3>Linhas que ficarão de fora</h3>
      <ul className={estilos.erros}>
        {resumo.comErro.slice(0, ERROS_NA_TELA).map(({ linha, motivo }) => (
          <li key={linha}>
            <strong>Linha {linha}:</strong> {motivo}
          </li>
        ))}
      </ul>
      {restantes > 0 && <p>E mais {restantes.toLocaleString("pt-BR")}. Corrija estas e confira de novo.</p>}
    </>
  );
}
