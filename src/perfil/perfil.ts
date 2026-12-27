import type { Contexto, Papel } from "@/acesso/contexto";
import { comContexto } from "@/banco/conexao";
import { normalizarCpf } from "@/colaboradores/cpf";
import { cifrarCpf, decifrarCpf } from "./cifra";
import { CAMPOS_DO_PERFIL, validarPerfil, type DadosDoPerfil, type ErrosDoPerfil } from "./validar";

export type Perfil = {
  dados: DadosDoPerfil;
  email: string;
  /** Empresa ou marca. A equipe interna não tem. */
  organizacao: string | null;
  /** Só para o RH e o Parceiro: o da empresa ou da marca, que a equipe cadastrou. */
  cnpj: string | null;
  /** Só os dois últimos números. O CPF inteiro não sai do servidor. */
  finalDoCpf: string | null;
  foto: Buffer | null;
  /** Quando o RH validou. Null também se a pessoa mudou algo depois. */
  conferidoEm: Date | null;
};

type Linha = DadosDoPerfil & { email: string; organizacao: string | null; cnpj: string | null; cpf_cifrado: Buffer | null; foto: Buffer | null; conferido_em: Date | null };

/** O perfil de quem está pedindo. O RH lê o dos funcionários por src/perfil/para-o-rh.ts. */
export async function buscarPerfil(contexto: Contexto): Promise<Perfil | null> {
  const { rows } = await comContexto(contexto, (banco) => banco.query<Linha>("SELECT * FROM meu_perfil()"));
  if (!rows[0]) return null;
  const { email, organizacao, cnpj, cpf_cifrado, foto, conferido_em, ...dados } = rows[0];
  const cpf = cpf_cifrado && decifrarCpf(cpf_cifrado, contexto.usuarioId);
  return { dados, email, organizacao, cnpj, finalDoCpf: cpf ? cpf.slice(-2) : null, foto, conferidoEm: conferido_em };
}

export async function salvarPerfil(
  contexto: Contexto,
  digitados: DadosDoPerfil,
): Promise<{ ok: true; dados: DadosDoPerfil } | { ok: false; erros: ErrosDoPerfil }> {
  const resultado = validarPerfil(digitados);
  if (resultado.ok) {
    const valores = CAMPOS_DO_PERFIL.map((campo) => resultado.dados[campo]);
    await comContexto(contexto, (banco) =>
      banco.query("SELECT salvar_meu_perfil($1, $2, $3, $4, $5, $6, $7, $8, $9)", valores),
    );
  }
  return resultado;
}

/** Pessoa física se identifica por CPF. RH e Parceiro entram por uma empresa, que tem CNPJ. */
export const usaCpf = (papel: Papel): boolean => papel === "colaborador" || papel === "admin";

/** Devolve false se o número não for de um CPF ou se o perfil não usa CPF. Não muda o CPF que o RH cadastrou. */
export async function guardarCpf(contexto: Contexto, digitado: string): Promise<boolean> {
  const cpf = normalizarCpf(digitado);
  if (!cpf || !usaCpf(contexto.papel)) return false;
  await comContexto(contexto, (banco) => banco.query("SELECT guardar_meu_cpf($1)", [cifrarCpf(cpf, contexto.usuarioId)]));
  return true;
}

export async function apagarCpf(contexto: Contexto): Promise<void> {
  await comContexto(contexto, (banco) => banco.query("SELECT guardar_meu_cpf(NULL)"));
}

export const MAIOR_FOTO = 200_000;

/** Só aceita o JPEG que a tela gera, já pequeno. Devolve false para qualquer outro arquivo. */
export async function guardarFoto(contexto: Contexto, foto: Buffer): Promise<boolean> {
  const jpeg = foto.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (!jpeg || foto.length > MAIOR_FOTO) return false;
  await comContexto(contexto, (banco) => banco.query("SELECT guardar_minha_foto($1)", [foto]));
  return true;
}

export async function apagarFoto(contexto: Contexto): Promise<void> {
  await comContexto(contexto, (banco) => banco.query("SELECT guardar_minha_foto(NULL)"));
}
