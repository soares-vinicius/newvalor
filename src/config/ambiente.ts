/** Lê uma variável obrigatória. O erro cita só o nome, nunca o valor. */
export function variavel(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Defina ${nome}. Veja .env.example.`);
  return valor;
}

const SEGREDO_DE_EXEMPLO = "somente-para-o-seu-computador";

/** Lê uma chave secreta e recusa a de exemplo fora do ambiente local. */
export function segredo(nome: string): string {
  const valor = variavel(nome);
  if (valor.length < 32) throw new Error(`${nome} precisa de 32 caracteres ou mais.`);
  if (valor.startsWith(SEGREDO_DE_EXEMPLO) && new URL(variavel("SITE_URL")).protocol === "https:") {
    throw new Error(`Troque o ${nome} de exemplo antes de publicar.`);
  }
  return valor;
}
