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

WITH m AS (INSERT INTO marca (nome) VALUES ('Cantina Exemplo') RETURNING id)
INSERT INTO usuario (email, papel, marca_id) SELECT 'parceiro@cantina.example', 'parceiro', id FROM m;
