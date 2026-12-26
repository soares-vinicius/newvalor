/** Campos que a biblioteca acrescenta ao pedido quando manda a pessoa entrar. São refeitos na volta. */
const DA_BIBLIOTECA = /^(sig|exp|ba_.*)$/;

/** O pedido do assistente que trouxe a pessoa à tela de entrada, ou vazio se ela veio por conta própria. */
export function pedidoDeAutorizacao(parametros: Record<string, string | string[] | undefined>): string {
  if (!parametros.client_id || !parametros.sig) return "";
  const pedido = new URLSearchParams();
  for (const [nome, valores] of Object.entries(parametros)) {
    for (const valor of [valores ?? []].flat()) pedido.append(nome, valor);
  }
  return pedido.toString();
}

/** Para onde ir depois de entrar. O destino é fixo, e a biblioteca confere o pedido de novo. */
export function continuarAutorizacao(pedido: string): string | null {
  const parametros = new URLSearchParams(pedido);
  if (!parametros.get("client_id")) return null;
  for (const nome of [...parametros.keys()]) if (DA_BIBLIOTECA.test(nome)) parametros.delete(nome);
  // A pessoa acabou de entrar. Sem isto, "prompt=login" pediria para entrar sem parar.
  const pedidos = (parametros.get("prompt") ?? "").split(" ").filter((valor) => valor && valor !== "login");
  if (pedidos.length) parametros.set("prompt", pedidos.join(" "));
  else parametros.delete("prompt");
  return `/api/auth/oauth2/authorize?${parametros}`;
}

/**
 * A pessoa decide a cada pedido. A biblioteca lembraria a primeira resposta e liberaria os próximos em silêncio,
 * e ainda não há tela para desfazer a autorização.
 */
export function pedirSempre(pedido: Request): Request {
  const url = new URL(pedido.url);
  if (!url.pathname.endsWith("/authorize")) return pedido;
  const login = (url.searchParams.get("prompt") ?? "").split(" ").includes("login");
  url.searchParams.set("prompt", login ? "login consent" : "consent");
  return new Request(url, pedido);
}
