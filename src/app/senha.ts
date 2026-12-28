import type { ErroDaSenha } from "@/entrada/senha";

/** Textos da senha nova, iguais no convite e no link de acesso. */
export const ERROS_DA_SENHA: Record<ErroDaSenha, { senha?: string; repetida?: string }> = {
  senha_curta: { senha: "Use de 8 a 200 letras, números ou sinais." },
  senha_facil: { senha: "Esta senha é fácil de descobrir. Evite sequências, repetições, seu CPF e seu e-mail." },
  senhas_diferentes: { repetida: "As duas senhas não são iguais. Digite de novo." },
};

export const CAMPOS_DA_SENHA = [
  { nome: "senha", rotulo: "Crie uma senha", tipo: "password", preenchimento: "new-password", ajuda: "Pelo menos 8 letras, números ou sinais." },
  { nome: "repetida", rotulo: "Repita a senha", tipo: "password", preenchimento: "new-password" },
] as const;
