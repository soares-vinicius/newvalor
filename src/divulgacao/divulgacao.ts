import { randomBytes } from "node:crypto";
import { after } from "next/server";
import type { ContextoRh } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { variavel } from "@/config/ambiente";
import { NOME_PRODUTO } from "@/config/produto";
import { tentarEnviar } from "@/email/enviar";

export type Divulgacao = {
  empresa: string;
  conviteLigado: boolean;
  /** Para onde o cartaz e a mensagem levam: o convite, se estiver ligado, ou a entrada comum. */
  endereco: string;
  /** Quando dá para enviar outro lembrete. Null: já dá. */
  proximoLembrete: Date | null;
};

export async function buscarDivulgacao(contexto: ContextoRh): Promise<Divulgacao> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ empresa: string; convite: string | null; proximo: Date | null }>(
      `SELECT e.nome AS empresa, d.convite,
              CASE WHEN d.lembrete_em > now() - interval '7 days' THEN d.lembrete_em + interval '7 days' END AS proximo
         FROM empresa e LEFT JOIN divulgacao d ON d.empresa_id = e.id WHERE e.id = ctx_empresa()`,
    ),
  );
  const { empresa, convite, proximo } = rows[0]!;
  return {
    empresa,
    conviteLigado: !!convite,
    endereco: new URL(convite ? `/convite/${convite}` : "/entrar", variavel("SITE_URL")).href,
    proximoLembrete: proximo,
  };
}

const MUDANCAS = {
  ligar: {
    acao: "convite.ligado",
    sql: `INSERT INTO divulgacao AS d (empresa_id, convite) VALUES (ctx_empresa(), $1)
          ON CONFLICT (empresa_id) DO UPDATE SET convite = excluded.convite WHERE d.convite IS NULL`,
  },
  // O endereço anterior deixa de valer na hora, inclusive nos cartazes já impressos.
  trocar: {
    acao: "convite.trocado",
    sql: "UPDATE divulgacao SET convite = $1 WHERE empresa_id = ctx_empresa() AND convite IS NOT NULL",
  },
  desligar: {
    acao: "convite.desligado",
    sql: "UPDATE divulgacao SET convite = NULL WHERE empresa_id = ctx_empresa() AND convite IS NOT NULL AND $1::text IS NOT NULL",
  },
} as const;
export type MudancaDoConvite = keyof typeof MUDANCAS;

/** Devolve false se nada mudou, como ao ligar um convite que já está ligado. */
export async function mudarConvite(contexto: ContextoRh, mudanca: MudancaDoConvite): Promise<boolean> {
  const { acao, sql } = MUDANCAS[mudanca];
  return comContexto(contexto, async (banco) => {
    const { rowCount } = await banco.query(sql, [randomBytes(10).toString("hex")]);
    if (rowCount !== 1) return false;
    await banco.query("INSERT INTO registro_auditoria (empresa_id, ator, acao) VALUES (ctx_empresa(), ctx_ator(), $1)", [acao]);
    return true;
  });
}

const ENVIOS_POR_VEZ = 10;

/**
 * Manda um e-mail a quem ainda não ativou a conta. O RH não sabe quem recebeu nem quantos foram: isso mostraria quem
 * ativou. Quem está sem e-mail não recebe. No máximo um por semana; false se ainda não passou o prazo.
 */
export async function enviarLembrete(contexto: ContextoRh): Promise<boolean> {
  const pessoas = await comContexto(contexto, async (banco) => {
    const { rowCount } = await banco.query(
      `INSERT INTO divulgacao AS d (empresa_id, lembrete_em) VALUES (ctx_empresa(), now())
       ON CONFLICT (empresa_id) DO UPDATE SET lembrete_em = now()
         WHERE d.lembrete_em IS NULL OR d.lembrete_em <= now() - interval '7 days'`,
    );
    if (rowCount !== 1) return null;
    await banco.query(
      "INSERT INTO registro_auditoria (empresa_id, ator, acao) VALUES (ctx_empresa(), ctx_ator(), 'colaborador.lembrete')",
    );
    const { rows } = await banco.query<{ email: string; empresa: string }>(
      `SELECT c.email, e.nome AS empresa FROM colaborador c JOIN empresa e ON e.id = c.empresa_id
        WHERE c.empresa_id = ctx_empresa() AND c.situacao = 'convidado' AND c.usuario_id IS NOT NULL`,
    );
    return rows;
  });
  if (!pessoas) return false;
  // Depois da resposta: o tempo de espera não revela quantas pessoas faltam.
  after(async () => {
    for (let i = 0; i < pessoas.length; i += ENVIOS_POR_VEZ) {
      await Promise.all(pessoas.slice(i, i + ENVIOS_POR_VEZ).map(lembrar));
    }
  });
  return true;
}

const lembrar = ({ email, empresa }: { email: string; empresa: string }) =>
  tentarEnviar({
    para: email,
    assunto: `Seus descontos na ${NOME_PRODUTO} esperam por você`,
    texto: `A empresa ${empresa} oferece a ${NOME_PRODUTO}, um clube de descontos, e sua conta ainda não foi ativada. Para começar, acesse ${new URL("/entrar", variavel("SITE_URL")).href} e use este e-mail. O RH não sabe quem recebeu esta mensagem.`,
  });
