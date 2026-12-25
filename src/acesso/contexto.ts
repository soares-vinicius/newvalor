/** Quem faz o pedido. Vem sempre da sessão, nunca de parâmetro enviado pela pessoa. */
export type Contexto =
  | { papel: "rh"; empresaId: string }
  | { papel: "colaborador"; empresaId: string; colaboradorId: string };

export type Papel = Contexto["papel"];
