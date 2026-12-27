import type { ContextoRh } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { protegerCpf } from "@/colaboradores/cpf";
import { semNulo } from "@/comum/texto";
import { VERSAO_DOS_TERMOS } from "@/termos/texto";
import { decifrarCpf } from "./cifra";
import type { DadosDoPerfil } from "./validar";

export type PerfilParaORh = {
  dados: DadosDoPerfil;
  cpf: string | null;
  /** Se é o mesmo CPF do cadastro feito pelo RH. */
  cpfConfere: boolean;
  foto: Buffer | null;
  /** Identifica o que está na tela: volta em validarPerfilDaPessoa. */
  lido: string;
  conferidoEm: Date | null;
};

type Linha = DadosDoPerfil & {
  usuario_id: string;
  cpf_cifrado: Buffer | null;
  cpf_hmac: Buffer;
  foto: Buffer | null;
  lido: string;
  conferido_em: Date | null;
};

/**
 * O que a pessoa escreveu, para o RH da empresa dela. Null: não preencheu, não aceitou os termos atuais ou nunca
 * entrou. A tela mostra os três casos iguais.
 */
export async function buscarPerfilDaPessoa(contexto: ContextoRh, colaboradorId: string): Promise<PerfilParaORh | null> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<Linha>(
      `SELECT p.usuario_id, p.nome, p.telefone, p.cep, p.rua, p.numero, p.complemento, p.bairro, p.cidade, p.uf,
              p.cpf_cifrado, c.cpf_hmac, p.foto, p.mudado_em::text AS lido, p.conferido_em
         FROM perfis_da_empresa($1) p JOIN colaborador c ON c.id = p.colaborador_id AND c.empresa_id = ctx_empresa()
        WHERE p.colaborador_id::text = $2`,
      [VERSAO_DOS_TERMOS, semNulo(colaboradorId)],
    ),
  );
  if (!rows[0]) return null;
  const { usuario_id, cpf_cifrado, cpf_hmac, foto, lido, conferido_em, ...dados } = rows[0];
  const cpf = cpf_cifrado && decifrarCpf(cpf_cifrado, usuario_id);
  return {
    dados,
    cpf,
    cpfConfere: !!cpf && protegerCpf(cpf, contexto.empresaId).equals(cpf_hmac),
    foto,
    lido,
    conferidoEm: conferido_em,
  };
}

/** Marca os dados como conferidos pelo RH. Devolve false se a pessoa mudou algo depois que a tela abriu. */
export async function validarPerfilDaPessoa(contexto: ContextoRh, colaboradorId: string, lido: string): Promise<boolean> {
  const { rows } = await comContexto(contexto, (banco) =>
    banco.query<{ validou: boolean }>("SELECT conferir_perfil($1, $2, $3) AS validou", [
      semNulo(colaboradorId),
      VERSAO_DOS_TERMOS,
      semNulo(lido),
    ]),
  );
  return rows[0]!.validou;
}
