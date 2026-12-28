-- Dados fictícios para o ambiente local. O domínio .example nunca recebe e-mail.
INSERT INTO usuario (email, papel) VALUES ('admin@vantae.example', 'admin');

WITH e AS (
  INSERT INTO empresa (nome, cnpj, preco_centavos) VALUES ('Empresa Aurora', '11222333000181', 400) RETURNING id
), u AS (
  INSERT INTO usuario (email, papel, empresa_id)
  SELECT v.email, v.papel::papel_usuario, e.id
    FROM e, (VALUES ('rh@aurora.example', 'rh'), ('ana@aurora.example', 'colaborador')) AS v (email, papel)
  RETURNING id, email, papel, empresa_id
)
INSERT INTO colaborador (empresa_id, usuario_id, email, cpf_hmac, situacao, termos_aceitos_em, termos_versao)
SELECT empresa_id, id, email, '\x01', 'ativo', now(), '2026-12-28.2' FROM u WHERE papel = 'colaborador';

WITH m AS (
  INSERT INTO marca (nome, cnpj) VALUES ('Cantina Exemplo', 'EXEMPLO0000154') RETURNING id
), u AS (
  INSERT INTO usuario (email, papel, marca_id) SELECT 'parceiro@cantina.example', 'parceiro', id FROM m
), l AS (
  -- Código de atendente que não existe: troque pela tela de lojas antes de usar.
  INSERT INTO loja (marca_id, nome, cidade, codigo_hash) SELECT id, 'Centro', 'São Paulo', 'sem-codigo' FROM m
  RETURNING id, marca_id
), o AS (
  INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao, preco_inicial_centavos)
  SELECT id, '15% no almoço', 'alimentacao', 15, now(), now() + interval '60 days', 500, 2, 'publicada', 2890 FROM m
  RETURNING id
)
INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) SELECT o.id, l.id, l.marca_id FROM o, l;

WITH m AS (
  INSERT INTO marca (nome, cnpj) VALUES ('Mercado Exemplo', 'EXEMPLO0000235') RETURNING id
), l AS (
  INSERT INTO loja (marca_id, nome, cidade, codigo_hash) SELECT id, 'Praia', 'Santos', 'sem-codigo-2' FROM m
  RETURNING id, marca_id
), o AS (
  INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao)
  SELECT id, '10% nas compras do mês', 'mercado', 10, now(), now() + interval '60 days', 1000, 1, 'publicada' FROM m
  RETURNING id
)
INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) SELECT o.id, l.id, l.marca_id FROM o, l;

-- Dois meses já fechados, para o painel do RH. São números inventados: não batem com as poucas pessoas acima.
INSERT INTO mes_fechado (mes)
SELECT (date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo') - m * interval '1 month')::date FROM generate_series(1, 2) AS m;
INSERT INTO adesao_mensal (empresa_id, mes, elegiveis, custo_centavos, ativos)
SELECT e.id, f.mes, 120, 48000, CASE WHEN f.mes = (SELECT max(mes) FROM mes_fechado) THEN 78 ELSE 63 END
  FROM empresa e, mes_fechado f WHERE e.nome = 'Empresa Aurora';
INSERT INTO relatorio_mensal (empresa_id, mes, categoria, pessoas, cupons_usados, economia_centavos)
SELECT e.id, (SELECT max(mes) FROM mes_fechado) - v.atras * interval '1 month', v.categoria, v.pessoas, v.cupons, v.economia
  FROM empresa e, (VALUES (0, 'alimentacao', 52, 131, 168350), (0, 'mercado', 34, 47, 98720), (0, 'demais', 19, 26, 74110),
                          (1, 'alimentacao', 41, 96, 121480), (1, 'demais', 22, 31, 65900))
       AS v (atras, categoria, pessoas, cupons, economia)
 WHERE e.nome = 'Empresa Aurora';
