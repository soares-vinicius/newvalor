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

const dataEHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/** Recebe a data em UTC e mostra o dia no horário de São Paulo. */
export function formatarData(quando: Date): string {
  return dataCurta.format(quando);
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
