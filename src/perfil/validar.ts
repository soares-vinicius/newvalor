import { normalizarNome } from "@/comum/nome";

export const CAMPOS_DO_PERFIL = ["nome", "telefone", "cep", "rua", "numero", "complemento", "bairro", "cidade", "uf"] as const;
export type CampoDoPerfil = (typeof CAMPOS_DO_PERFIL)[number];
export type DadosDoPerfil = Record<CampoDoPerfil, string>;
export type ErrosDoPerfil = Partial<DadosDoPerfil>;

export const ESTADOS =
  "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

/** Celular ou fixo com DDD. Aceita o 55 do Brasil na frente. */
export function normalizarTelefone(digitado: string): string | null {
  if (!/^[\d\s()+.-]+$/.test(digitado)) return null;
  const numeros = digitado.replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  return /^[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(numeros) ? numeros : null;
}

export const formatarTelefone = (numeros: string): string => numeros.replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");
export const formatarCep = (numeros: string): string => numeros.replace(/^(\d{5})(\d{3})$/, "$1-$2");

/** Todo campo é opcional: em branco, apaga. */
export function validarPerfil(dados: DadosDoPerfil): { ok: true; dados: DadosDoPerfil } | { ok: false; erros: ErrosDoPerfil } {
  const erros: ErrosDoPerfil = {};
  const limpos = { ...dados };
  for (const campo of CAMPOS_DO_PERFIL) {
    const digitado = dados[campo].trim();
    const texto = digitado && normalizarNome(digitado);
    if (texto === null) erros[campo] = "Use até 120 letras.";
    else limpos[campo] = texto;
  }
  // Sem número no nome: evita que alguém guarde um CPF ali.
  if (/\d/.test(limpos.nome)) erros.nome ??= "Escreva só o nome, sem números.";
  if (limpos.telefone) {
    const telefone = normalizarTelefone(limpos.telefone);
    if (telefone) limpos.telefone = telefone;
    else erros.telefone = "Confira o telefone, com DDD. Exemplo: (11) 91234-5678";
  }
  if (limpos.cep) {
    if (/^\d{5}[-\s]?\d{3}$/.test(limpos.cep)) limpos.cep = limpos.cep.replace(/\D/g, "");
    else erros.cep = "O CEP tem 8 números. Exemplo: 01001-000";
  }
  if (limpos.numero.length > 10) erros.numero = "Use até 10 letras ou números.";
  if (limpos.uf && !ESTADOS.includes(limpos.uf)) erros.uf = "Escolha um estado da lista.";
  return Object.keys(erros).length ? { ok: false, erros } : { ok: true, dados: limpos };
}
