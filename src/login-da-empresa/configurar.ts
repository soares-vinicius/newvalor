import type { ContextoAdmin } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarEmail } from "@/comum/email";
import { semNulo } from "@/comum/texto";
import { emDemonstracao } from "@/config/demonstracao";
import { fechar } from "./cifra";
import { descobrir } from "./provedor";

export type DadosDoLogin = { emissor: string; cliente: string; segredo: string; dominios: string };
export type ErrosDoLogin = Partial<{
  emissor: "invalido";
  cliente: "invalido";
  segredo: "faltando";
  dominios: "invalido" | "aberto" | "repetido";
}>;
export type ResultadoDoLogin =
  | { ok: true }
  | { ok: false; erros: ErrosDoLogin }
  | { ok: false; motivo: "demonstracao" | "inexistente" };

/** Nestes, o e-mail não prova que a pessoa é da empresa. A lista não é completa: a equipe confere cada domínio. */
const ABERTOS = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "outlook.com.br", "hotmail.com", "hotmail.com.br", "live.com", "msn.com",
  "yahoo.com", "yahoo.com.br", "icloud.com", "me.com", "proton.me", "protonmail.com", "uol.com.br", "bol.com.br",
  "terra.com.br", "ig.com.br", "globo.com", "globomail.com",
]);

export type LoginAtual = Omit<DadosDoLogin, "segredo"> & { obrigatorio: boolean };

/** Sem o segredo, que não volta para a tela. Null: a empresa não usa. */
export async function buscarLogin(contexto: ContextoAdmin, empresaId: string): Promise<LoginAtual | null> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<LoginAtual>(
      `SELECT emissor, cliente, obrigatorio,
              (SELECT string_agg(dominio, ', ' ORDER BY dominio) FROM dominio_do_login d WHERE d.empresa_id = l.empresa_id) AS dominios
         FROM login_da_empresa l WHERE empresa_id::text = $1`,
      [semNulo(empresaId)],
    ),
  );
  return rows[0] ?? null;
}

/** Liga ou muda o login da empresa, depois de conferir que o serviço responde. */
export async function salvarLogin(
  contexto: ContextoAdmin,
  empresaId: string,
  digitado: DadosDoLogin,
  obrigatorio: boolean,
): Promise<ResultadoDoLogin> {
  // No site público, qualquer visita entra como equipe e escolheria para onde o servidor faz pedidos.
  if (emDemonstracao()) return { ok: false, motivo: "demonstracao" };
  const atual = await buscarLogin(contexto, empresaId);
  const cliente = digitado.cliente.trim();
  const segredo = digitado.segredo.trim();
  const dominios = [...new Set(digitado.dominios.toLowerCase().split(/[\s,;]+/).filter(Boolean).map((texto) => texto.replace(/^@/, "")))];
  const provedor = await descobrir(digitado.emissor.trim());
  // O segredo guardado só serve para o serviço em que nasceu: não vai para outro endereço.
  const mesmoServico = atual?.emissor === provedor?.emissor && atual?.cliente === cliente;
  const erros: ErrosDoLogin = {
    ...(!provedor && { emissor: "invalido" }),
    ...((!cliente || cliente.length > 300) && { cliente: "invalido" }),
    ...(!segredo && !mesmoServico && { segredo: "faltando" }),
    ...((!dominios.length || !dominios.every((dominio) => normalizarEmail(`x@${dominio}`))) && { dominios: "invalido" }),
    ...(dominios.some((dominio) => ABERTOS.has(dominio)) && { dominios: "aberto" }),
  };
  if (!provedor || Object.keys(erros).length) return { ok: false, erros };

  try {
    return await comContexto(contexto, async (banco): Promise<ResultadoDoLogin> => {
      const { rows } = await banco.query<{ id: string }>("SELECT id FROM empresa WHERE id::text = $1 FOR UPDATE", [semNulo(empresaId)]);
      if (!rows[0]) return { ok: false, motivo: "inexistente" };
      const { id } = rows[0];
      if (segredo) {
        await banco.query(
          `INSERT INTO login_da_empresa VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (empresa_id) DO UPDATE SET emissor = $2, cliente = $3, segredo_cifrado = $4, obrigatorio = $5`,
          [id, provedor.emissor, cliente, fechar(id, segredo), obrigatorio],
        );
      } else {
        // Se outra pessoa da equipe mudou o serviço agora há pouco, o segredo guardado já não é o dele.
        const { rowCount } = await banco.query(
          "UPDATE login_da_empresa SET obrigatorio = $4 WHERE empresa_id = $1 AND emissor = $2 AND cliente = $3",
          [id, provedor.emissor, cliente, obrigatorio],
        );
        if (!rowCount) return { ok: false, erros: { segredo: "faltando" } };
      }
      await banco.query("DELETE FROM dominio_do_login WHERE empresa_id = $1", [id]);
      await banco.query("INSERT INTO dominio_do_login SELECT unnest($2::text[]), $1", [id, dominios]);
      await banco.query(
        "INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id) VALUES ($1, ctx_ator(), 'login.ligado', $1)",
        [id],
      );
      return { ok: true };
    });
  } catch (erro) {
    const { code, constraint } = erro as { code?: string; constraint?: string };
    if (code === "23505" && constraint === "dominio_do_login_pkey") return { ok: false, erros: { dominios: "repetido" } };
    throw erro;
  }
}

/** Todos voltam a entrar por código. Quem já entrou continua. False se já estava desligado. */
export async function desligarLogin(contexto: ContextoAdmin, empresaId: string): Promise<boolean> {
  return comContexto(contexto, async (banco) => {
    const { rows } = await banco.query<{ id: string }>(
      "DELETE FROM login_da_empresa WHERE empresa_id::text = $1 RETURNING empresa_id AS id",
      [semNulo(empresaId)],
    );
    if (!rows[0]) return false;
    await banco.query(
      "INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id) VALUES ($1, ctx_ator(), 'login.desligado', $1)",
      [rows[0].id],
    );
    return true;
  });
}
