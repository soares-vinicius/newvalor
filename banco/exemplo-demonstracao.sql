-- Mais dados fictícios, só para o site de demonstração. Roda depois de exemplo.sql.
WITH novas (marca, loja, cidade, titulo, categoria, desconto, cnpj) AS (
  VALUES ('Casa Modelo',     'Pinheiros',  'São Paulo', '12% em móveis e decoração',    'casa',     12, 'EXEMPLO0000316'),
         ('Farmácia Modelo', 'Gonzaga',    'Santos',    '20% em higiene e bem-estar',   'saude',    20, 'EXEMPLO0000405'),
         ('Cine Exemplo',    'Paulista',   'São Paulo', 'Ingresso com 40% de desconto', 'lazer',    40, 'EXEMPLO0000588'),
         ('Escola Exemplo',  'Cambuí',     'Campinas',  '25% no curso de inglês',       'educacao', 25, 'EXEMPLO0000669'),
         ('Moda Exemplo',    'Taquaral',   'Campinas',  '15% na coleção nova',          'moda',     15, 'EXEMPLO0000740')
), m AS (
  INSERT INTO marca (nome, cnpj) SELECT marca, cnpj FROM novas RETURNING id, nome
), l AS (
  INSERT INTO loja (marca_id, nome, cidade, codigo_hash)
  SELECT m.id, n.loja, n.cidade, 'sem-codigo-' || n.marca FROM novas n JOIN m ON m.nome = n.marca
  RETURNING id, marca_id
), o AS (
  INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, situacao)
  SELECT m.id, n.titulo, n.categoria, n.desconto, now(), now() + interval '60 days', 300, 1, 'publicada'
    FROM novas n JOIN m ON m.nome = n.marca
  RETURNING id, marca_id
)
INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) SELECT o.id, l.id, l.marca_id FROM o JOIN l USING (marca_id);

-- Uma promoção esperando a equipe aprovar.
WITH o AS (
  INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa)
  SELECT id, '30% no jantar de terça', 'alimentacao', 30, now(), now() + interval '30 days', 200, 1
    FROM marca WHERE nome = 'Cantina Exemplo'
  RETURNING id, marca_id
)
INSERT INTO oferta_loja (oferta_id, loja_id, marca_id) SELECT o.id, l.id, l.marca_id FROM o JOIN loja l USING (marca_id);

-- Colegas da Ana, para a lista do RH.
WITH u AS (
  INSERT INTO usuario (email, papel, empresa_id)
  SELECT v.nome || '@aurora.example', 'colaborador', e.id
    FROM empresa e, (VALUES ('bruno'), ('carla'), ('diego'), ('elisa')) AS v (nome)
   WHERE e.nome = 'Empresa Aurora'
  RETURNING id, email, empresa_id
)
INSERT INTO colaborador (empresa_id, usuario_id, email, cpf_hmac)
SELECT empresa_id, id, email, convert_to(email, 'UTF8') FROM u;

-- Outra empresa: a equipe vê as duas, e o RH de uma nunca vê as pessoas da outra.
WITH e AS (
  INSERT INTO empresa (nome, cnpj) VALUES ('Empresa Boreal', '11444777000161') RETURNING id
), u AS (
  INSERT INTO usuario (email, papel, empresa_id)
  SELECT v.nome || '@boreal.example', v.papel::papel_usuario, e.id
    FROM e, (VALUES ('rh', 'rh'), ('fabio', 'colaborador'), ('gisele', 'colaborador')) AS v (nome, papel)
  RETURNING id, email, papel, empresa_id
)
INSERT INTO colaborador (empresa_id, usuario_id, email, cpf_hmac)
SELECT empresa_id, id, email, convert_to(email, 'UTF8') FROM u WHERE papel = 'colaborador';

-- Uma promoção com tudo preenchido, aberta também para quem não entrou.
UPDATE oferta
   SET descricao = E'Vale para o prato principal, de segunda a sexta, das 11h às 15h.\nNão inclui bebidas nem sobremesa.',
       etiquetas = '{almoço,massas,família}', publica = true,
       descricao_busca = '15% de desconto no almoço da Cantina Exemplo, de segunda a sexta, para quem é do clube.'
 WHERE titulo = '15% no almoço';

-- Uma marca que usa o próprio código, em vez do cupom do clube.
UPDATE oferta SET forma = 'codigo', codigo_promocional = 'VANTAE15', etiquetas = '{roupas,coleção nova}'
 WHERE titulo = '15% na coleção nova';
