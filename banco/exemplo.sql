-- Dados fictícios para o ambiente local. O domínio .example nunca recebe e-mail.
INSERT INTO usuario (email, papel) VALUES ('admin@vantae.example', 'admin');

WITH e AS (
  INSERT INTO empresa (nome, cnpj) VALUES ('Empresa Aurora', '11222333000181') RETURNING id
), u AS (
  INSERT INTO usuario (email, papel, empresa_id)
  SELECT v.email, v.papel::papel_usuario, e.id
    FROM e, (VALUES ('rh@aurora.example', 'rh'), ('ana@aurora.example', 'colaborador')) AS v (email, papel)
  RETURNING id, email, papel, empresa_id
)
INSERT INTO colaborador (empresa_id, usuario_id, email, cpf_hmac, situacao, termos_aceitos_em, termos_versao)
SELECT empresa_id, id, email, '\x01', 'ativo', now(), '2026-12-25' FROM u WHERE papel = 'colaborador';

WITH m AS (
  INSERT INTO marca (nome) VALUES ('Cantina Exemplo') RETURNING id
), u AS (
  INSERT INTO usuario (email, papel, marca_id) SELECT 'parceiro@cantina.example', 'parceiro', id FROM m
), l AS (
  -- Código de atendente que não existe: troque pela tela de lojas antes de usar.
  INSERT INTO loja (marca_id, nome, cidade, codigo_hash) SELECT id, 'Centro', 'São Paulo', 'sem-codigo' FROM m
  RETURNING id, marca_id
), o AS (
  INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao)
  SELECT id, '15% no almoço', 'alimentacao', 15, now(), now() + interval '60 days', 500, 2, 'publicada' FROM m
  RETURNING id
)
INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) SELECT o.id, l.id, l.marca_id FROM o, l;

WITH m AS (
  INSERT INTO marca (nome) VALUES ('Mercado Exemplo') RETURNING id
), l AS (
  INSERT INTO loja (marca_id, nome, cidade, codigo_hash) SELECT id, 'Praia', 'Santos', 'sem-codigo-2' FROM m
  RETURNING id, marca_id
), o AS (
  INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao)
  SELECT id, '10% nas compras do mês', 'mercado', 10, now(), now() + interval '60 days', 1000, 1, 'publicada' FROM m
  RETURNING id
)
INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) SELECT o.id, l.id, l.marca_id FROM o, l;
