import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { normalizarCpf, protegerCpf } from "@/colaboradores/cpf";
import { normalizarMatricula } from "@/colaboradores/matricula";
import { normalizarEmail } from "@/comum/email";
import { semNulo } from "@/comum/texto";
import { emDemonstracao } from "@/config/demonstracao";
import { entradaPorSenha } from "@/config/entrada";
import { normalizarCnpj } from "@/empresas/cnpj";
import { abrirSessao, conexoesDaEntrada, hmac } from "./autenticacao";
import { buscarConvite } from "./convite";
import { buscarConviteDeFamiliar } from "./familiar";

export const MENOR_SENHA = 8;
const MAIOR_SENHA = 200;
/** Erros no convite de uma empresa em 15 minutos. Alto, porque muita gente entra junto no primeiro dia. */
const ERROS_POR_CONVITE = 100;

const CUSTO = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const calcular = (senha: string, sal: Buffer) =>
  new Promise<Buffer>((pronto, falhou) =>
    scrypt(senha.normalize("NFKC"), sal, 32, CUSTO, (erro, chave) => (erro ? falhou(erro) : pronto(chave))),
  );

async function resumir(senha: string): Promise<string> {
  const sal = randomBytes(16);
  return ["scrypt", sal.toString("base64"), (await calcular(senha, sal)).toString("base64")].join("$");
}

async function confere(senha: string, resumo: string): Promise<boolean> {
  const [, sal, chave] = resumo.split("$");
  return timingSafeEqual(await calcular(senha, Buffer.from(sal!, "base64")), Buffer.from(chave!, "base64"));
}

/** Gasta o mesmo tempo quando a conta não existe. */
const RESUMO_DE_NINGUEM = `scrypt$${"A".repeat(22)}==$${"A".repeat(43)}=`;

export type ErroDaSenha = "senha_curta" | "senha_facil" | "senhas_diferentes";

/** `proibidos` são os dados que outra pessoa conhece, como o CPF. */
export function conferirSenhaNova(senha: string, repetida: string, proibidos: string[] = []): ErroDaSenha | null {
  if (senha.length < MENOR_SENHA || senha.length > MAIOR_SENHA) return "senha_curta";
  const simples = senha.toLowerCase();
  const soLetrasENumeros = (texto: string) => texto.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const emSequencia = ["01234567890123456789", "98765432109876543210", "abcdefghijklmnopqrstuvwxyz"].some((s) => s.includes(simples));
  const facil =
    new Set(simples).size < 4 ||
    emSequencia ||
    /^(senha|nexo|password|mudar)\W*\d*\W*$/.test(simples) ||
    proibidos.some((dado) => soLetrasENumeros(dado) !== "" && soLetrasENumeros(dado) === soLetrasENumeros(senha));
  if (facil) return "senha_facil";
  return senha === repetida ? null : "senhas_diferentes";
}

export type ResultadoDaSenha = "ok" | "nao_confere" | "bloqueado" | "mais_de_uma";
type Entrada<R> = { resultado: R; cookies: string[] };
const recusar = <R>(resultado: R): Entrada<R> => ({ resultado, cookies: [] });

async function perguntar(sql: string, valores: unknown[]): Promise<boolean> {
  const { rows } = await conexoesDaEntrada().query<{ resposta: boolean }>(`SELECT ${sql} AS resposta`, valores);
  return rows[0]!.resposta;
}

/** A resposta é a mesma para conta que não existe, sem senha, desligada ou com a senha errada. */
export async function entrarComSenha(digitado: string, senha: string, cabecalhos: Headers): Promise<Entrada<ResultadoDaSenha>> {
  if (!entradaPorSenha() || emDemonstracao()) return recusar("nao_confere");
  const quem = semNulo(digitado).trim();
  const email = normalizarEmail(quem);
  const cpf = email ? null : normalizarCpf(quem);
  const matricula = email ? null : normalizarMatricula(quem);
  const cnpj = email ? null : normalizarCnpj(quem);
  if ((!email && !cpf && !matricula && !cnpj) || !senha || senha.length > MAIOR_SENHA) return recusar("nao_confere");

  // Um só contador para "123" e "000.000.001-23", que são o mesmo CPF.
  const chave = hmac("senha-errada", email ?? cpf ?? cnpj ?? matricula!);
  if (!(await perguntar("reservar_tentativa($1)", [chave]))) return recusar("bloqueado");

  const banco = conexoesDaEntrada();
  const empresas = cpf ? (await banco.query<{ id: string }>("SELECT empresas_para_entrar() AS id")).rows : [];
  const { rows: contas } = await banco.query<{ email: string; resumo: string }>(
    "SELECT email, resumo FROM contas_para_entrar($1, $2, $3, $4)",
    [email, cnpj, empresas.map(({ id }) => protegerCpf(cpf!, id)), matricula],
  );
  if (contas.length === 0) await confere(senha, RESUMO_DE_NINGUEM);
  const certas = [];
  for (const conta of contas) if (await confere(senha, conta.resumo)) certas.push(conta);
  if (!certas[0]) return recusar("nao_confere");
  // A mesma matrícula e a mesma senha em duas empresas: só o e-mail diz quem é.
  if (certas.length > 1) return recusar("mais_de_uma");
  await banco.query("SELECT limpar_tentativas($1)", [chave]);
  return { resultado: "ok", cookies: await abrirSessao(certas[0].email, cabecalhos) };
}

export type DadosDoPrimeiroAcesso = { documento: string; email: string };
export type ResultadoDoPrimeiroAcesso =
  | "ok"
  | "documento_invalido"
  | "email_invalido"
  | "convite_invalido"
  | "bloqueado"
  | "nao_confere"
  | ErroDaSenha;
type Pedido = DadosDoPrimeiroAcesso & { senha: string; repetida: string };

/** Cria a senha de quem o RH cadastrou. Só no primeiro acesso: depois, quem sabe o CPF de um colega não troca a senha dele. */
export async function criarSenhaPeloConvite(convite: string, pedido: Pedido, cabecalhos: Headers): Promise<Entrada<ResultadoDoPrimeiroAcesso>> {
  const empresa = !entradaPorSenha() || emDemonstracao() ? null : await buscarConvite(convite);
  if (!empresa) return recusar("convite_invalido");
  const cpf = normalizarCpf(pedido.documento);
  const matricula = normalizarMatricula(pedido.documento);
  if (!cpf && !matricula) return recusar("documento_invalido");
  return criar(pedido, hmac("convite-errado", empresa.id), cabecalhos, (email, resumo) =>
    perguntar("criar_senha_pelo_convite($1, $2, $3, $4, $5)", [convite, cpf && protegerCpf(cpf, empresa.id), matricula, email, resumo]),
  );
}

/** Familiar não tem matrícula: usa só o CPF. */
export async function criarSenhaDeFamiliar(codigo: string, pedido: Pedido, cabecalhos: Headers): Promise<Entrada<ResultadoDoPrimeiroAcesso>> {
  const convite = !entradaPorSenha() || emDemonstracao() ? null : await buscarConviteDeFamiliar(codigo);
  if (!convite) return recusar("convite_invalido");
  const cpf = normalizarCpf(pedido.documento);
  if (!cpf) return recusar("documento_invalido");
  return criar(pedido, hmac("convite-errado", convite.id), cabecalhos, (email, resumo) =>
    perguntar("criar_senha_de_familiar($1, $2, $3, $4, $5)", [codigo, protegerCpf(cpf, convite.empresa_id), email, randomBytes(32), resumo]),
  );
}

async function criar(
  pedido: Pedido,
  chave: Buffer,
  cabecalhos: Headers,
  gravar: (email: string, resumo: string) => Promise<boolean>,
): Promise<Entrada<ResultadoDoPrimeiroAcesso>> {
  const email = normalizarEmail(pedido.email);
  if (!email) return recusar("email_invalido");
  const erro = conferirSenhaNova(pedido.senha, pedido.repetida, [pedido.documento, email]);
  if (erro) return recusar(erro);
  if (await perguntar("tentativa_bloqueada($1)", [chave])) return recusar("bloqueado");
  if (!(await gravar(email, await resumir(pedido.senha)))) {
    await perguntar("reservar_tentativa($1, $2)", [chave, ERROS_POR_CONVITE]);
    return recusar("nao_confere");
  }
  return { resultado: "ok", cookies: await abrirSessao(email, cabecalhos) };
}

/** O código tem 256 bits sorteados: um resumo simples basta, e quem lê o banco não consegue usar o link. */
export const resumirLink = (codigo: string): Buffer => createHash("sha256").update(codigo).digest();

/** O e-mail da conta, ou null se o link venceu ou já foi usado. */
export async function contaDoLink(codigo: string): Promise<string | null> {
  if (!entradaPorSenha() || emDemonstracao()) return null;
  const { rows } = await conexoesDaEntrada().query<{ email: string | null }>("SELECT conta_do_link($1) AS email", [resumirLink(codigo)]);
  return rows[0]!.email;
}

export async function usarLink(
  codigo: string,
  { senha, repetida }: { senha: string; repetida: string },
  cabecalhos: Headers,
): Promise<Entrada<"ok" | "link_invalido" | ErroDaSenha>> {
  const conta = await contaDoLink(codigo);
  if (!conta) return recusar("link_invalido");
  const erro = conferirSenhaNova(senha, repetida, [conta]);
  if (erro) return recusar(erro);
  const { rows } = await conexoesDaEntrada().query<{ email: string | null }>("SELECT usar_link_de_acesso($1, $2) AS email", [
    resumirLink(codigo),
    await resumir(senha),
  ]);
  const email = rows[0]!.email;
  if (!email) return recusar("link_invalido");
  await conexoesDaEntrada().query("SELECT limpar_tentativas($1)", [hmac("senha-errada", email)]);
  return { resultado: "ok", cookies: await abrirSessao(email, cabecalhos) };
}
