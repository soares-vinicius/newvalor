import type pg from "pg";
import type { ContextoAdmin, ContextoDeEmpresa, ContextoParceiro } from "../../src/acesso/contexto";
import { VERSAO_DOS_TERMOS } from "../../src/termos/texto";

export const AURORA = {
  empresa: "aaaaaaaa-0000-4000-8000-000000000001",
  rh: "aaaaaaaa-0000-4000-8000-000000000003",
  colaborador: "aaaaaaaa-0000-4000-8000-000000000002",
};
export const BRISA = {
  empresa: "bbbbbbbb-0000-4000-8000-000000000001",
  rh: "bbbbbbbb-0000-4000-8000-000000000003",
  colaborador: "bbbbbbbb-0000-4000-8000-000000000002",
};
export const MARCA = "cccccccc-0000-4000-8000-000000000001";
export const OFERTA = "dddddddd-0000-4000-8000-000000000001";

/** Duas empresas fictícias, com uma linha em cada tabela que guarda dado de empresa. */
export async function criarDados(dono: pg.Client) {
  await dono.query(`
    INSERT INTO marca (id, nome) VALUES ('${MARCA}', 'Mercado Exemplo');
    INSERT INTO oferta (id, marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao)
      VALUES ('${OFERTA}', '${MARCA}', '10% na compra', 'mercado', 10, now() - interval '1 day', now() + interval '30 days', 100, 1, 'publicada');
  `);
  for (const [nome, dados] of [["Aurora", AURORA], ["Brisa", BRISA]] as const) {
    const { empresa, colaborador, rh } = dados;
    const dominio = `${nome.toLowerCase()}.example`;
    await dono.query(`
      INSERT INTO empresa (id, nome, cnpj)
        VALUES ('${empresa}', 'Empresa ${nome}', '${`TESTE${nome}`.toUpperCase().padEnd(12, "0")}00');
      INSERT INTO usuario (id, email, papel, empresa_id) VALUES ('${rh}', 'rh@${dominio}', 'rh', '${empresa}');
      INSERT INTO usuario (id, email, papel, empresa_id)
        VALUES ('${colaborador}', 'pessoa@${dominio}', 'colaborador', '${empresa}');
      INSERT INTO colaborador (id, usuario_id, empresa_id, email, cpf_hmac, situacao, termos_aceitos_em, termos_versao)
        VALUES ('${colaborador}', '${colaborador}', '${empresa}', 'pessoa@${dominio}', '\\x01', 'ativo', now(), '${VERSAO_DOS_TERMOS}');
      INSERT INTO cupom (empresa_id, colaborador_id, oferta_id, codigo, desconto_percent, expira_em)
        VALUES ('${empresa}', '${colaborador}', '${OFERTA}', 'TESTE${nome}', 10, now() + interval '1 day');
      INSERT INTO aviso_do_cupom (cupom_id, empresa_id, colaborador_id, oferta_id, funcionou)
        SELECT id, empresa_id, colaborador_id, oferta_id, true FROM cupom WHERE codigo = 'TESTE${nome}';
      INSERT INTO troca_de_email (colaborador_id, empresa_id, email_novo, avisada_em)
        VALUES ('${colaborador}', '${empresa}', 'pessoa.nova@${dominio}', now());
      INSERT INTO divulgacao (empresa_id, convite) VALUES ('${empresa}', md5('${nome}')::varchar(20));
      INSERT INTO ligacao_da_folha (empresa_id, chave) VALUES ('${empresa}', sha256('${nome}'));
      INSERT INTO login_da_empresa VALUES ('${empresa}', 'https://login.${dominio}', 'x', 'x');
      INSERT INTO dominio_do_login VALUES ('${dominio}', '${empresa}');
      INSERT INTO entrada_por_convite VALUES ('${colaborador}', '${empresa}', 'x@${dominio}', sha256('x'), now());
      INSERT INTO convite_familiar (titular_id, empresa_id, apelido, codigo, expira_em)
        VALUES ('${colaborador}', '${empresa}', 'Irmã', substr(md5('familiar ${nome}'), 1, 20), now() + interval '7 days');
      INSERT INTO favorito_oferta (colaborador_id, empresa_id, oferta_id) VALUES ('${colaborador}', '${empresa}', '${OFERTA}');
      INSERT INTO favorito_marca (colaborador_id, empresa_id, marca_id) VALUES ('${colaborador}', '${empresa}', '${MARCA}');
      INSERT INTO pedido_de_loja (colaborador_id, empresa_id, nome, cidade) VALUES ('${colaborador}', '${empresa}', 'Loja Pedida', 'Santos');
      INSERT INTO aparelho_com_aviso (colaborador_id, empresa_id, endereco) VALUES ('${colaborador}', '${empresa}', 'https://fcm.googleapis.com/${nome}');
      INSERT INTO aviso_enviado (colaborador_id, empresa_id, ultimo) VALUES ('${colaborador}', '${empresa}', now());
      INSERT INTO relatorio_mensal VALUES ('${empresa}', '2026-12-01', 'mercado', 12, 20, 50000);
      INSERT INTO adesao_mensal VALUES ('${empresa}', '2026-12-01', 120, 63);
      INSERT INTO registro_auditoria (empresa_id, ator, acao) VALUES ('${empresa}', 'sistema', 'colaborador.importacao');
    `);
  }
}

export async function apagarDados(dono: pg.Client) {
  await dono.query(
    `TRUNCATE empresa, usuario, colaborador, marca, loja, oferta, oferta_loja, cupom,
              relatorio_mensal, adesao_mensal, registro_auditoria CASCADE`,
  );
}

export const RH_AURORA: ContextoDeEmpresa = { papel: "rh", usuarioId: AURORA.rh, empresaId: AURORA.empresa };
export const PESSOA_AURORA: ContextoDeEmpresa = {
  papel: "colaborador",
  usuarioId: AURORA.colaborador,
  empresaId: AURORA.empresa,
  colaboradorId: AURORA.colaborador,
  termosAceitos: true,
};
export const ADMIN: ContextoAdmin = { papel: "admin", usuarioId: "eeeeeeee-0000-4000-8000-000000000001" };

/** Cuida da marca do cupom de exemplo. O acesso dela é criado só nos testes que precisam. */
export const PARCEIRO: ContextoParceiro = {
  papel: "parceiro",
  usuarioId: "cccccccc-0000-4000-8000-000000000003",
  marcaId: MARCA,
};
