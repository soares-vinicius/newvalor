import type { ContextoRh } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarCpf, protegerCpf } from "./cpf";
import { normalizarMatricula } from "./matricula";
import { semNulo } from "@/comum/texto";
import { VERSAO_DOS_TERMOS } from "@/termos/texto";

export const PESSOAS_POR_LISTA = 50;

const CONDICOES = {
  todas: "true",
  com_acesso: "NOT p.desligada",
  email_a_confirmar: 'p."emailAConfirmar"',
  sem_email: "p.email IS NULL AND NOT p.desligada",
  desligadas: "p.desligada",
  perfil_a_conferir: 'p."perfilAConferir"',
};
export type Situacao = keyof typeof CONDICOES;
export type Filtro = { busca: string; situacao: Situacao; pagina: number };

/** Não diz quem ativou a conta: perfil vazio, não aceito e nunca aberto aparecem iguais. */
export type Pessoa = {
  id: string;
  /** Null: ainda não entrou pelo convite da empresa. */
  email: string | null;
  /** Vazio se a pessoa não preencheu ou ainda não aceitou que o RH veja. */
  nome: string;
  desligada: boolean;
  emailAConfirmar: boolean;
  perfilAConferir: boolean;
};
export type Lista = { filtro: Filtro; pessoas: Pessoa[]; total: number; paginas: number };

/** O filtro vem do navegador: valor desconhecido vira o padrão, e página depois do fim vira a última. */
export async function listarColaboradores(contexto: ContextoRh, pedido: Partial<Filtro> = {}): Promise<Lista> {
  const busca = semNulo(String(pedido.busca ?? "")).trim().toLowerCase();
  // Quem não tem e-mail nem nome só se acha pelo CPF, que o banco guarda protegido: precisa ser o número inteiro.
  const cpf = normalizarCpf(busca);
  const situacao = Object.hasOwn(CONDICOES, pedido.situacao ?? "") ? pedido.situacao! : "todas";
  const DA_LISTA = `
    FROM (SELECT c.id, c.email, c.situacao = 'desligado' AS desligada, t.colaborador_id IS NOT NULL AS "emailAConfirmar",
                 coalesce(f.nome, '') AS nome, f.colaborador_id IS NOT NULL AND f.conferido_em IS NULL AS "perfilAConferir"
            FROM colaborador c LEFT JOIN troca_de_email t ON t.colaborador_id = c.id AND t.empresa_id = c.empresa_id
            LEFT JOIN perfis_da_empresa($2) f ON f.colaborador_id = c.id
           WHERE c.empresa_id = ctx_empresa() AND (strpos(coalesce(c.email, ''), $1) > 0 OR strpos(lower(f.nome), $1) > 0 OR c.cpf_hmac = $3 OR c.matricula = $4)) p
   WHERE ${CONDICOES[situacao]}`;
  const valores = [busca, VERSAO_DOS_TERMOS, cpf && protegerCpf(cpf, contexto.empresaId), normalizarMatricula(busca)];
  return comContexto(contexto, async (banco) => {
    const { rows } = await banco.query<{ total: number }>(`SELECT count(*)::int AS total ${DA_LISTA}`, [
      ...valores,
    ]);
    const { total } = rows[0]!;
    const paginas = Math.max(1, Math.ceil(total / PESSOAS_POR_LISTA));
    const pagina = Math.min(paginas, Math.max(1, Math.trunc(Number(pedido.pagina)) || 1));
    const { rows: pessoas } = await banco.query<Pessoa>(
      `SELECT p.* ${DA_LISTA} ORDER BY p.desligada, p.email, p.id LIMIT $5 OFFSET $6`,
      [...valores, PESSOAS_POR_LISTA, (pagina - 1) * PESSOAS_POR_LISTA],
    );
    return { filtro: { busca, situacao, pagina }, pessoas, total, paginas };
  });
}
