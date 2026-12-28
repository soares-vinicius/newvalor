/** Quem faz o pedido. Vem sempre da sessão, nunca de parâmetro enviado pela pessoa. */
export type ContextoRh = { papel: "rh"; usuarioId: string; empresaId: string };

/** Sem aceitar a versão atual dos termos, a pessoa só abre a página dos termos. */
export type ContextoColaborador = {
  papel: "colaborador";
  usuarioId: string;
  empresaId: string;
  colaboradorId: string;
  termosAceitos: boolean;
  /** Entrou pelo convite de um funcionário. Usa o clube igual, mas o RH não o vê e ele não convida ninguém. */
  familiar?: true;
};

export type ContextoDeEmpresa = ContextoRh | ContextoColaborador;

/** Equipe interna. Não pertence a empresa nenhuma e usa outra conexão com o banco. */
export type ContextoAdmin = { papel: "admin"; usuarioId: string };

/** Quem cuida de uma marca. Não vê empresas nem pessoas e usa outra conexão com o banco. */
export type ContextoParceiro = { papel: "parceiro"; usuarioId: string; marcaId: string };

export type Contexto = ContextoDeEmpresa | ContextoAdmin | ContextoParceiro;

/** Quem ainda não entrou. O banco só mostra as promoções que o Parceiro marcou como públicas. */
export const VISITANTE = { papel: "visitante" } as const;
export type Visitante = typeof VISITANTE;

export type Papel = Contexto["papel"];
