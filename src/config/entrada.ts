/**
 * Site sem envio de e-mail: a pessoa entra com CPF, matrícula, CNPJ ou e-mail e uma senha.
 * Sem a variável, a entrada é pelo código enviado por e-mail.
 */
export const entradaPorSenha = (): boolean => process.env.ENTRADA_POR_SENHA === "1";
