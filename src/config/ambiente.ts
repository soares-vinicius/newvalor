/** Lê uma variável obrigatória. O erro cita só o nome, nunca o valor. */
export function variavel(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Defina ${nome}. Veja .env.example.`);
  return valor;
}
