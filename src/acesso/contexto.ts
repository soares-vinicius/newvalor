/** Quem faz o pedido. Vem sempre da sessão, nunca de parâmetro enviado pela pessoa. */
export type Contexto =
  | { papel: "rh"; usuarioId: string; empresaId: string }
  | { papel: "colaborador"; usuarioId: string; empresaId: string; colaboradorId: string };

export type Papel = Contexto["papel"];
