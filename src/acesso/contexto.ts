/** Quem faz o pedido. Vem sempre da sessão, nunca de parâmetro enviado pela pessoa. */
export type ContextoRh = { papel: "rh"; usuarioId: string; empresaId: string };

/** Sem aceitar os termos, a pessoa só abre a página dos termos. */
export type ContextoColaborador = {
  papel: "colaborador";
  usuarioId: string;
  empresaId: string;
  colaboradorId: string;
  termosAceitos: boolean;
};

export type ContextoDeEmpresa = ContextoRh | ContextoColaborador;

/** Equipe interna. Não pertence a empresa nenhuma e usa outra conexão com o banco. */
export type ContextoAdmin = { papel: "admin"; usuarioId: string };

export type Contexto = ContextoDeEmpresa | ContextoAdmin;

export type Papel = Contexto["papel"];
