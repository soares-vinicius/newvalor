import { normalizarEmail } from "@/comum/email";
import { normalizarCpf } from "./cpf";
import { TAMANHO_MAXIMO } from "./limites";
import { normalizarMatricula } from "./matricula";

export type LinhaValida = { linha: number; email: string | null; cpf: string; matricula: string | null };
/** Só o número da linha e o motivo: o conteúdo pode ser um CPF. */
export type LinhaComErro = { linha: number; motivo: string };
export type Planilha =
  | { ok: false; motivo: string }
  | { ok: true; validas: LinhaValida[]; comErro: LinhaComErro[]; colunasIgnoradas: number };
/** A folha também diz quem saiu. */
export type EnvioDaFolha = { ok: false; motivo: string } | (Extract<Planilha, { ok: true }> & { desligar: string[] });

function decodificar(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes); // como o Excel em português costuma salvar
  }
}

type Registro = { linha: number; campos: string[] };

/** Lê CSV com campos entre aspas. O número da linha é o que a pessoa vê no Excel. */
function separar(texto: string, separador: string): Registro[] {
  const registros: Registro[] = [];
  let campos: string[] = [];
  let campo = "";
  let entreAspas = false;
  const fecharRegistro = () => {
    campos.push(campo);
    registros.push({ linha: registros.length + 1, campos });
    campos = [];
    campo = "";
  };
  for (let i = 0; i < texto.length; i++) {
    const letra = texto[i]!;
    if (entreAspas) {
      if (letra !== '"') campo += letra;
      else if (texto[i + 1] === '"') campo += texto[++i];
      else entreAspas = false;
    } else if (letra === '"' && campo.trim() === "") {
      campo = "";
      entreAspas = true;
    } else if (letra === separador) {
      campos.push(campo);
      campo = "";
    } else if (letra === "\n") {
      fecharRegistro();
    } else {
      campo += letra;
    }
  }
  if (campo || campos.length) fecharRegistro();
  return registros;
}

const nomeDaColuna = (texto: string) => texto.toLowerCase().replace(/[^a-z]/g, "");

type Tabela = { ok: false; motivo: string } | { ok: true; colunas: string[]; registros: Registro[] };

function abrirTabela(bytes: Uint8Array): Tabela {
  if (bytes.length === 0) return { ok: false, motivo: "O arquivo está vazio." };
  if (bytes.length > TAMANHO_MAXIMO) {
    return { ok: false, motivo: "O arquivo passa de 900 KB. Divida a lista em partes menores." };
  }
  if ((bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) {
    return { ok: false, motivo: "Este é um arquivo do Excel. Abra-o, escolha “Salvar como” e use o formato CSV." };
  }

  const texto = decodificar(bytes).replace(/\r\n?/g, "\n");
  const cabecalhoCru = texto.split("\n", 1)[0]!;
  const separador = [";", ",", "\t"].find((opcao) => cabecalhoCru.includes(opcao)) ?? ";";
  const [cabecalho, ...registros] = separar(texto, separador);
  const colunas = cabecalho!.campos.map(nomeDaColuna);
  if (!colunas.includes("email") || !colunas.includes("cpf")) {
    return { ok: false, motivo: "A primeira linha precisa ter os títulos “email” e “cpf”." };
  }
  return { ok: true, colunas, registros: registros.filter(({ campos }) => campos.some((campo) => campo.trim() !== "")) };
}

export function lerPlanilha(bytes: Uint8Array): Planilha {
  const tabela = abrirTabela(bytes);
  if (!tabela.ok) return tabela;
  if (tabela.registros.length === 0) return { ok: false, motivo: SEM_PESSOAS };
  return lerPessoas(tabela.colunas, tabela.registros, 2);
}

/**
 * O arquivo da folha tem a coluna “situacao”: “ativo”, “desligado” ou em branco, que vale como ativo.
 * Outro valor vira erro na linha: férias e afastamento não são desligamento, e adivinhar poderia cortar o acesso de alguém.
 */
export function lerEnvioDaFolha(bytes: Uint8Array): EnvioDaFolha {
  const tabela = abrirTabela(bytes);
  if (!tabela.ok) return tabela;
  if (tabela.registros.length === 0) return { ok: false, motivo: SEM_PESSOAS };
  const { colunas, registros } = tabela;
  // nomeDaColuna tira o que não é letra comum, então “Situação” chega como “situao”.
  const colunaSituacao = colunas.findIndex((nome) => nome === "situacao" || nome === "situao");
  const colunaCpf = colunas.indexOf("cpf");
  const situacaoDe = ({ campos }: Registro) => (campos[colunaSituacao] ?? "").trim().toLowerCase();

  const comErro: LinhaComErro[] = [];
  const ativas: Registro[] = [];
  const saidas = new Set<string>();
  const ficam = new Set<string>();
  for (const registro of registros) {
    const situacao = situacaoDe(registro);
    const cpf = normalizarCpf(registro.campos[colunaCpf] ?? "");
    if (situacao === "desligado") {
      if (cpf) saidas.add(cpf);
      else comErro.push({ linha: registro.linha, motivo: "CPF inválido." });
      continue;
    }
    if (cpf) ficam.add(cpf);
    if (situacao === "" || situacao === "ativo") ativas.push(registro);
    else comErro.push({ linha: registro.linha, motivo: "A situação precisa ser “ativo” ou “desligado”." });
  }
  const pessoas = lerPessoas(colunas, ativas, colunaSituacao < 0 ? 2 : 3);
  return {
    ...pessoas,
    comErro: [...comErro, ...pessoas.comErro].sort((a, b) => a.linha - b.linha),
    // Quem saiu e foi recontratado aparece duas vezes na folha: vale o contrato que não foi encerrado.
    desligar: [...saidas].filter((cpf) => !ficam.has(cpf)),
  };
}

const SEM_PESSOAS = "A planilha não tem nenhuma pessoa.";

function lerPessoas(colunas: string[], registros: Registro[], conhecidas: number): Extract<Planilha, { ok: true }> {
  const colunaEmail = colunas.indexOf("email");
  const colunaCpf = colunas.indexOf("cpf");
  // Opcional. nomeDaColuna tira o que não é letra comum, então “Matrícula” chega como “matrcula”.
  const colunaMatricula = colunas.findIndex((nome) => nome === "matricula" || nome === "matrcula");

  const validas: LinhaValida[] = [];
  const comErro: LinhaComErro[] = [];
  const emails = new Map<string, number>();
  const cpfs = new Map<string, number>();
  const matriculas = new Map<string, number>();
  for (const { linha, campos } of registros) {
    const semEmail = (campos[colunaEmail] ?? "").trim() === ""; // a pessoa informa o dela ao entrar pelo convite
    const email = normalizarEmail(campos[colunaEmail] ?? "");
    const cpf = normalizarCpf(campos[colunaCpf] ?? "");
    const matriculaDigitada = (campos[colunaMatricula] ?? "").trim();
    const matricula = normalizarMatricula(matriculaDigitada);
    const anterior = (cpf && cpfs.get(cpf)) || (email && emails.get(email));
    if (!email && !semEmail && !cpf) comErro.push({ linha, motivo: "E-mail e CPF inválidos." });
    else if (!email && !semEmail) comErro.push({ linha, motivo: "E-mail inválido." });
    else if (!cpf) comErro.push({ linha, motivo: "CPF inválido." });
    else if (anterior) comErro.push({ linha, motivo: `Repete o e-mail ou o CPF da linha ${anterior}.` });
    else if (matriculaDigitada && !matricula) comErro.push({ linha, motivo: "Matrícula inválida." });
    else if (matricula && matriculas.has(matricula)) comErro.push({ linha, motivo: `Repete a matrícula da linha ${matriculas.get(matricula)}.` });
    else {
      if (email) emails.set(email, linha);
      cpfs.set(cpf, linha);
      if (matricula) matriculas.set(matricula, linha);
      validas.push({ linha, email, cpf, matricula });
    }
  }
  return { ok: true, validas, comErro, colunasIgnoradas: colunas.filter((nome) => nome).length - conhecidas - (colunaMatricula < 0 ? 0 : 1) };
}
