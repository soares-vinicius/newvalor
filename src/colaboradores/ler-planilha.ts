import { normalizarEmail } from "@/comum/email";
import { normalizarCpf } from "./cpf";
import { TAMANHO_MAXIMO } from "./limites";

export type LinhaValida = { linha: number; email: string | null; cpf: string };
/** Só o número da linha e o motivo: o conteúdo pode ser um CPF. */
export type LinhaComErro = { linha: number; motivo: string };
export type Planilha =
  | { ok: false; motivo: string }
  | { ok: true; validas: LinhaValida[]; comErro: LinhaComErro[]; colunasIgnoradas: number };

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

export function lerPlanilha(bytes: Uint8Array): Planilha {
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
  const colunaEmail = colunas.indexOf("email");
  const colunaCpf = colunas.indexOf("cpf");
  if (colunaEmail < 0 || colunaCpf < 0) {
    return { ok: false, motivo: "A primeira linha precisa ter os títulos “email” e “cpf”." };
  }

  const validas: LinhaValida[] = [];
  const comErro: LinhaComErro[] = [];
  const emails = new Map<string, number>();
  const cpfs = new Map<string, number>();
  for (const { linha, campos } of registros) {
    if (campos.every((campo) => campo.trim() === "")) continue;
    const semEmail = (campos[colunaEmail] ?? "").trim() === ""; // a pessoa informa o dela ao entrar pelo convite
    const email = normalizarEmail(campos[colunaEmail] ?? "");
    const cpf = normalizarCpf(campos[colunaCpf] ?? "");
    const anterior = (cpf && cpfs.get(cpf)) || (email && emails.get(email));
    if (!email && !semEmail && !cpf) comErro.push({ linha, motivo: "E-mail e CPF inválidos." });
    else if (!email && !semEmail) comErro.push({ linha, motivo: "E-mail inválido." });
    else if (!cpf) comErro.push({ linha, motivo: "CPF inválido." });
    else if (anterior) comErro.push({ linha, motivo: `Repete o e-mail ou o CPF da linha ${anterior}.` });
    else {
      if (email) emails.set(email, linha);
      cpfs.set(cpf, linha);
      validas.push({ linha, email, cpf });
    }
  }
  if (validas.length + comErro.length === 0) return { ok: false, motivo: "A planilha não tem nenhuma pessoa." };
  return { ok: true, validas, comErro, colunasIgnoradas: colunas.filter((nome) => nome).length - 2 };
}
