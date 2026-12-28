const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dataCurta = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

/** 184300 vira "R$ 1.843,00". */
export function formatarCentavos(centavos: number): string {
  if (!Number.isInteger(centavos)) throw new Error("O valor deve estar em centavos inteiros.");
  return moeda.format(centavos / 100);
}

/** 400 vira "4,00", para campo de formulário e planilha. */
export function escreverCentavos(centavos: number): string {
  return `${Math.floor(centavos / 100)},${String(centavos % 100).padStart(2, "0")}`;
}

/** "1.234,56", "1234,5" e "12.50" viram centavos. Null se não for um valor maior que zero. */
export function lerCentavos(texto: string): number | null {
  const limpo = texto.replace(/R\$|\s/g, "");
  if (!/^(\d{1,3}(\.\d{3})+(,\d{1,2})?|\d+([,.]\d{1,2})?)$/.test(limpo)) return null;
  const [reais, centavos = ""] = limpo.replace(/\.(?=\d{3})/g, "").split(/[,.]/);
  const total = Number(reais) * 100 + Number(centavos.padEnd(2, "0"));
  return total > 0 && total <= MAIOR_VALOR ? total : null;
}

const MAIOR_VALOR = 2_147_483_647; // o maior inteiro da coluna no banco

const dataEHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/** Recebe a data em UTC e mostra o dia no horário de São Paulo. */
export function formatarData(quando: Date): string {
  return dataCurta.format(quando);
}

const mesPorExtenso = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

/** "2026-12" vira "dezembro de 2026". */
export function formatarMes(mes: string): string {
  return mesPorExtenso.format(new Date(`${mes}-01T00:00:00Z`));
}

/** O dia de hoje em São Paulo, como "2027-01-05". Serve para comparar com campo de data. */
export function hojeEmSaoPaulo(agora = new Date()): string {
  const [dia, mes, ano] = dataCurta.format(agora).split("/");
  return `${ano}-${mes}-${dia}`;
}

/** Dia e hora no horário de São Paulo. */
export function formatarDataEHora(quando: Date): string {
  return dataEHora.format(quando);
}
