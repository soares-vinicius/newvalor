import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const estranha = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
const emBase64 = (valor: object) => Buffer.from(JSON.stringify(valor)).toString("base64url");

/** Um serviço de login fictício (OpenID Connect), para testar sem depender de Microsoft ou Google. */
export class ProvedorDeTeste {
  static readonly CLIENTE = "clube-de-teste";
  static readonly SEGREDO = "segredo-ficticio:com sinais/+";

  /** O que o token diz. Os testes mudam para simular um serviço errado ou malicioso. */
  dados: Record<string, unknown> = {};
  assinarComOutraChave = false;
  metodos: string[] | undefined = ["client_secret_basic"];
  /** A pessoa que "digita a senha" na página da empresa. */
  email = "";
  trocas = 0;
  private servidor!: Server;
  private pedidos = new Map<string, URLSearchParams>();

  get emissor(): string {
    return `http://localhost:${(this.servidor.address() as AddressInfo).port}/empresa`;
  }

  async abrir(porta = 0): Promise<this> {
    this.servidor = createServer(async (pedido, resposta) => {
      const url = new URL(pedido.url!, this.emissor);
      const json = (corpo: object, situacao = 200) =>
        resposta.writeHead(situacao, { "content-type": "application/json" }).end(JSON.stringify(corpo));
      if (url.pathname === "/empresa/.well-known/openid-configuration") {
        return json({
          issuer: this.emissor,
          authorization_endpoint: `${this.emissor}/autorizar`,
          token_endpoint: `${this.emissor}/token`,
          jwks_uri: `${this.emissor}/chaves`,
          token_endpoint_auth_methods_supported: this.metodos,
        });
      }
      if (url.pathname === "/empresa/chaves") {
        return json({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "1", alg: "RS256", use: "sig" }] });
      }
      if (url.pathname === "/empresa/autorizar") {
        return resposta.writeHead(302, { location: this.autorizar(url.href) }).end();
      }
      let corpo = "";
      for await (const parte of pedido) corpo += parte;
      const troca = this.trocar(new URLSearchParams(corpo), pedido.headers.authorization);
      return troca ? json({ access_token: "x", token_type: "Bearer", id_token: troca }) : json({ error: "invalid_grant" }, 400);
    });
    await new Promise<void>((pronto) => this.servidor.listen(porta, "localhost", pronto));
    return this;
  }

  fechar(): Promise<unknown> {
    this.servidor.closeAllConnections();
    return new Promise((pronto) => this.servidor.close(pronto));
  }

  /** O que a página de login faz depois da senha: manda a pessoa de volta com um código. */
  autorizar(destino: string): string {
    const pedido = new URL(destino).searchParams;
    const codigo = randomUUID();
    this.pedidos.set(codigo, pedido);
    const volta = new URL(pedido.get("redirect_uri")!);
    volta.searchParams.set("code", codigo);
    volta.searchParams.set("state", pedido.get("state")!);
    return volta.href;
  }

  private trocar(corpo: URLSearchParams, autorizacao: string | undefined): string | null {
    this.trocas++;
    const pedido = this.pedidos.get(corpo.get("code") ?? "");
    this.pedidos.delete(corpo.get("code") ?? "");
    const basico = `Basic ${Buffer.from([ProvedorDeTeste.CLIENTE, ProvedorDeTeste.SEGREDO].map((t) => new URLSearchParams([["", t]]).toString().slice(1)).join(":")).toString("base64")}`;
    const provou = this.metodos?.includes("client_secret_post")
      ? corpo.get("client_secret") === ProvedorDeTeste.SEGREDO
      : autorizacao === basico;
    const desafio = createHash("sha256").update(corpo.get("code_verifier") ?? "").digest("base64url");
    if (!pedido || !provou || desafio !== pedido.get("code_challenge")) return null;
    if (corpo.get("redirect_uri") !== pedido.get("redirect_uri")) return null;
    const agora = Math.floor(Date.now() / 1000);
    const texto = `${emBase64({ alg: "RS256", kid: "1" })}.${emBase64({
      iss: this.emissor,
      aud: ProvedorDeTeste.CLIENTE,
      sub: "pessoa",
      iat: agora,
      exp: agora + 300,
      nonce: pedido.get("nonce"),
      email: this.email || pedido.get("login_hint"),
      ...this.dados,
    })}`;
    return `${texto}.${sign("sha256", Buffer.from(texto), this.assinarComOutraChave ? estranha : privateKey).toString("base64url")}`;
  }
}
