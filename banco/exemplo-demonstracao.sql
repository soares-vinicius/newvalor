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
   SET descricao = E'Vale para o prato principal, de segunda a sexta, das 11h às 15h.',
       etiquetas = '{almoço,massas,família}', publica = true,
       descricao_busca = '15% de desconto no almoço da Cantina Exemplo, de segunda a sexta, para quem é do clube.'
 WHERE titulo = '15% no almoço';

-- Uma marca que usa o próprio código, em vez do cupom do clube.
UPDATE oferta SET forma = 'codigo', codigo_promocional = 'NEXO15', etiquetas = '{roupas,coleção nova}'
 WHERE titulo = '15% na coleção nova';

-- Daqui em diante, dados para testar cada filtro, etiqueta e situação. O que cada conta mostra está em docs/contas-de-teste.md.

-- Datas diferentes, para "Mais novas" e "Mais antigas" terem uma ordem que se confere. "15% no almoço" fica sempre primeiro.
UPDATE oferta o SET inicio = now() - v.dias * interval '1 day', publicada_em = now() - v.dias * interval '1 day'
  FROM (VALUES ('10% nas compras do mês', 6), ('12% em móveis e decoração', 9), ('20% em higiene e bem-estar', 12),
               ('Ingresso com 40% de desconto', 15), ('25% no curso de inglês', 18), ('15% na coleção nova', 21)) AS v (titulo, dias)
 WHERE o.titulo = v.titulo;

INSERT INTO marca (nome, cnpj, situacao)
SELECT v.nome, v.cnpj, v.situacao::situacao_marca
  FROM (VALUES ('Burger Exemplo',      'EXEMPLO0000820', 'ativa'), ('Padaria Modelo',       'EXEMPLO0000901', 'ativa'),
               ('Construção Exemplo',  'EXEMPLO0001045', 'ativa'), ('Eletro Exemplo',       'EXEMPLO0001126', 'ativa'),
               ('Academia Exemplo',    'EXEMPLO0001207', 'ativa'), ('Ótica Exemplo',        'EXEMPLO0001398', 'ativa'),
               ('Livraria Exemplo',    'EXEMPLO0001479', 'ativa'), ('Parque Exemplo',       'EXEMPLO0001550', 'ativa'),
               ('Hotel Modelo',        'EXEMPLO0001630', 'ativa'), ('Calçados Exemplo',     'EXEMPLO0001711', 'ativa'),
               ('Oficina Exemplo',     'EXEMPLO0001800', 'ativa'), ('Lavanderia Modelo',    'EXEMPLO0001983', 'ativa'),
               ('Pet Exemplo',         'EXEMPLO0002017', 'ativa'), ('Marca Nova Exemplo',   'EXEMPLO0002106', 'ativa'),
               ('Marca Saiu Exemplo',  'EXEMPLO0002289', 'inativa')) AS v (nome, cnpj, situacao);

INSERT INTO loja (marca_id, nome, cidade, codigo_hash)
SELECT m.id, v.loja, v.cidade, concat_ws('-', 'sem-codigo', v.marca, v.loja, v.cidade)
  FROM (VALUES ('Mercado Exemplo', 'Mooca', 'São Paulo'), ('Mercado Exemplo', 'Centro', 'Guarulhos'),
               ('Mercado Exemplo', 'Centro', 'Osasco'), ('Mercado Exemplo', 'Tijuca', 'Rio de Janeiro'),
               ('Mercado Exemplo', 'Savassi', 'Belo Horizonte'),
               ('Burger Exemplo', 'Tatuapé', 'São Paulo'), ('Burger Exemplo', 'Icaraí', 'Niterói'),
               ('Burger Exemplo', 'Boa Viagem', 'Recife'), ('Padaria Modelo', 'Jardim', 'Santo André'),
               ('Construção Exemplo', 'Eldorado', 'Contagem'), ('Construção Exemplo', 'Batel', 'Curitiba'),
               ('Eletro Exemplo', 'Barra', 'Salvador'), ('Eletro Exemplo', 'Aldeota', 'Fortaleza'),
               ('Academia Exemplo', 'Asa Sul', 'Brasília'), ('Academia Exemplo', 'Moema', 'São Paulo'),
               ('Livraria Exemplo', 'Moinhos', 'Porto Alegre'), ('Livraria Exemplo', 'Centro', 'Curitiba'),
               ('Parque Exemplo', 'Barra', 'Rio de Janeiro'), ('Hotel Modelo', 'Carmo', 'Olinda'),
               ('Calçados Exemplo', 'Setor Bueno', 'Goiânia'), ('Calçados Exemplo', 'Centro', 'Belo Horizonte'),
               ('Oficina Exemplo', 'Adrianópolis', 'Manaus'), ('Oficina Exemplo', 'Lapa', 'São Paulo'),
               ('Lavanderia Modelo', 'Botafogo', 'Rio de Janeiro'), ('Pet Exemplo', 'Trindade', 'Florianópolis'),
               ('Pet Exemplo', 'Cambuí', 'Campinas'), ('Marca Saiu Exemplo', 'Centro', 'São Paulo')) AS v (marca, loja, cidade)
  JOIN marca m ON m.nome = v.marca;

-- Uma marca em todas as capitais: "Próximo a mim" encontra algo perto de qualquer uma delas.
INSERT INTO loja (marca_id, nome, cidade, codigo_hash)
SELECT m.id, 'Centro', c.cidade, 'sem-codigo-otica-' || c.cidade
  FROM marca m, unnest(ARRAY['Aracaju', 'Belém', 'Belo Horizonte', 'Boa Vista', 'Brasília', 'Campo Grande', 'Cuiabá', 'Curitiba',
         'Florianópolis', 'Fortaleza', 'Goiânia', 'João Pessoa', 'Macapá', 'Maceió', 'Manaus', 'Natal', 'Palmas', 'Porto Alegre',
         'Porto Velho', 'Recife', 'Rio Branco', 'Rio de Janeiro', 'Salvador', 'São Luís', 'São Paulo', 'Teresina', 'Vitória']) AS c (cidade)
 WHERE m.nome = 'Ótica Exemplo';

-- As que aparecem para o funcionário. Cada uma vale em todas as lojas da marca.
WITH novas (marca, titulo, categoria, desconto, ha_dias, por_dias, por_pessoa, etiquetas, descricao) AS (
  VALUES ('Burger Exemplo',     '35% no combo da casa',            'alimentacao', 35,  1, 45, 3, '{hambúrguer,lanche,jantar}', 'Vale para um combo por visita, no salão ou para viagem.'),
         ('Burger Exemplo',     '50% na segunda sobremesa',        'alimentacao', 50,  2, 30, 1, '{sobremesa,lanche}', 'O desconto vale para a sobremesa de menor valor.'),
         ('Padaria Modelo',     '10% no pão e no café da manhã',   'alimentacao', 10, 25, 90, 5, '{padaria,café da manhã}', 'Todos os dias, das 6h às 11h.'),
         ('Mercado Exemplo',    '18% em frutas e verduras',        'mercado',     18,  3, 20, 4, '{feira,orgânicos,família}', 'Às terças e quintas, na seção de hortifrúti.'),
         ('Mercado Exemplo',    '5% em produtos de limpeza',       'mercado',      5, 23, 60, 2, '{limpeza,casa}', ''),
         ('Construção Exemplo', '8% em tintas e ferramentas',      'casa',         8,  5, 60, 2, '{reforma,tintas}', 'Não inclui entrega nem instalação.'),
         ('Eletro Exemplo',     '22% em eletroportáteis',          'casa',        22,  8,  3, 1, '{cozinha,tecnologia}', 'Últimos dias. Vale para um aparelho por pessoa.'),
         ('Academia Exemplo',   '60% nos três primeiros meses',    'saude',       60,  4, 40, 1, '{treino,bem-estar}', 'Só para matrícula nova.'),
         ('Ótica Exemplo',      '30% em óculos de grau',           'saude',       30,  7, 75, 1, '{óculos,saúde}', 'Leve a receita. Vale para armação com lentes.'),
         ('Livraria Exemplo',   '20% em livros didáticos',         'educacao',    20, 10, 50, 3, '{livros,volta às aulas,família}', ''),
         ('Livraria Exemplo',   '70% no curso de escrita on-line', 'educacao',    70, 11, 25, 1, '{curso,livros}', 'Use o código da loja para liberar o curso.'),
         ('Parque Exemplo',     '45% no passaporte de um dia',     'lazer',       45, 13, 80, 2, '{passeio,família,férias}', 'Para adultos e crianças, de quarta a domingo.'),
         ('Hotel Modelo',       '28% na segunda diária',           'viagens',     28, 14, 100, 1, '{viagem,férias}', 'Com reserva feita direto no hotel.'),
         ('Hotel Modelo',       '17% na estadia de sete noites',   'viagens',     17, 24, 70, 1, '{viagem,férias}', 'Com café da manhã incluído.'),
         ('Calçados Exemplo',   '33% no segundo par',              'moda',        33, 16, 35, 2, '{tênis,calçados}', ''),
         ('Oficina Exemplo',    '15% na revisão do carro',         'servicos',    15, 17, 55, 1, '{carro,revisão}', 'Mão de obra. Peças são cobradas à parte.'),
         ('Lavanderia Modelo',  '24% na lavagem de edredom',       'servicos',    24, 19, 28, 2, '{casa,limpeza}', ''),
         ('Pet Exemplo',        '26% em banho e tosa',             'outros',      26, 20, 42, 4, '{cachorro,gato,pet}', 'Com hora marcada, para cães e gatos.'),
         ('Pet Exemplo',        '9% em ração',                     'outros',       9, 22, 65, 3, '{cachorro,gato,pet}', '')
)
INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, publicada_em, fim, limite_total, limite_por_pessoa,
                    situacao, etiquetas, descricao, forma, codigo_promocional)
SELECT m.id, n.titulo, n.categoria, n.desconto, now() - n.ha_dias * interval '1 day', now() - n.ha_dias * interval '1 day',
       now() + n.por_dias * interval '1 day', 400, n.por_pessoa, 'publicada', n.etiquetas::text[], n.descricao,
       CASE WHEN n.titulo LIKE '%on-line' THEN 'codigo' ELSE 'cupom' END::forma_de_uso,
       CASE WHEN n.titulo LIKE '%on-line' THEN 'ESCRITA70' END
  FROM novas n JOIN marca m ON m.nome = n.marca;

-- Uma de cada tipo sem porcentagem.
WITH novas (marca, titulo, categoria, tipo, centavos, leve, pague, beneficio, ha_dias, descricao) AS (
  VALUES ('Casa Modelo',      'Luminárias com desconto',      'casa',        'valor',        5000, NULL, NULL, NULL, 26, 'Vale para uma luminária por cupom.'),
         ('Burger Exemplo',   'Milk-shake em dobro',          'alimentacao', 'leve_pague',   NULL, 2,    1,    NULL, 27, 'Os dois milk-shakes são do mesmo tamanho.'),
         ('Livraria Exemplo', 'Presente na compra de um livro', 'educacao',  'brinde',       NULL, NULL, NULL, '1 caderno de bolso', 28, 'Um presente por compra, enquanto durar o estoque.'),
         ('Farmácia Modelo',  'Entrega por nossa conta',      'saude',       'frete_gratis', NULL, NULL, NULL, NULL, 29, 'Para pedidos feitos na loja e entregues em Santos.'),
         ('Academia Exemplo', 'Comece com um professor',      'saude',       'servico',      NULL, NULL, NULL, 'avaliação física sem custo', 30, 'Com hora marcada, só para quem é do clube.')
)
INSERT INTO oferta (marca_id, titulo, categoria, tipo, desconto_percent, desconto_centavos, leve, pague, beneficio, inicio, publicada_em,
                    fim, limite_total, limite_por_pessoa, situacao, descricao)
SELECT m.id, n.titulo, n.categoria, n.tipo::tipo_de_oferta, NULL, n.centavos::int, n.leve::int, n.pague::int, n.beneficio,
       now() - n.ha_dias * interval '1 day', now() - n.ha_dias * interval '1 day', now() + interval '60 days', 300, 2, 'publicada', n.descricao
  FROM novas n JOIN marca m ON m.nome = n.marca;

-- Cashback fictício: a pessoa paga tudo e junta um saldo. Só a demonstração aceita criar outras.
INSERT INTO oferta (marca_id, titulo, categoria, tipo, cashback_percent, inicio, publicada_em, fim, limite_total, limite_por_pessoa, situacao, descricao)
SELECT id, 'Compras para a casa com saldo de volta', 'casa', 'cashback', 10, now() - interval '31 days', now() - interval '31 days',
       now() + interval '60 days', 300, 5, 'publicada', 'O cashback é uma simulação: o saldo é fictício, e nenhum dinheiro é pago.'
  FROM marca WHERE nome = 'Casa Modelo';

-- As que NÃO aparecem para o funcionário. O título diz o motivo, menos na de utilidades, que volta ao ar quando a equipe confere.
WITH novas (marca, titulo, categoria, desconto, comeca, termina, situacao, motivo) AS (
  VALUES ('Mercado Exemplo',    '14% em carnes (só começa daqui a 10 dias)', 'mercado', 14,  10, 40, 'publicada', NULL),
         ('Mercado Exemplo',    '16% em refrigerantes (venceu ontem)',             'mercado', 16, -30, -1, 'publicada', NULL),
         ('Mercado Exemplo',    '40% em congelados (esgotada)',              'mercado', 40, -10, 30, 'publicada', NULL),
         ('Mercado Exemplo',    '12% em padaria e frios',                    'mercado', 12,   0, 30, 'em_analise', NULL),
         ('Casa Modelo',        '19% em utilidades', 'casa', 19, -20, 30, 'publicada', NULL),
         ('Moda Exemplo',       '20% em jaquetas (pausada)',                 'moda',    20, -12, 30, 'pausada', NULL),
         ('Moda Exemplo',       '10% em acessórios (encerrada)',             'moda',    10, -50, 20, 'encerrada', NULL),
         ('Moda Exemplo',       '80% em toda a loja (devolvida)',            'moda',    80,   0, 30, 'devolvida', 'Diga quais peças entram no desconto.'),
         ('Marca Saiu Exemplo', '25% de uma marca inativa',                  'outros',  25, -10, 30, 'publicada', NULL)
)
INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, emitidos, limite_por_pessoa,
                    situacao, motivo_devolucao)
SELECT m.id, n.titulo, n.categoria, n.desconto, now() + n.comeca * interval '1 day', now() + n.termina * interval '1 day',
       50, CASE WHEN n.titulo LIKE '%(esgotada)' THEN 50 ELSE 0 END, 1, n.situacao::situacao_oferta, n.motivo
  FROM novas n JOIN marca m ON m.nome = n.marca;

-- Mudança pedida em uma promoção que está no ar, para a fila da equipe.
INSERT INTO oferta (marca_id, titulo, categoria, desconto_percent, inicio, fim, limite_total, limite_por_pessoa, etiquetas,
                    forma, codigo_promocional, edicao_de)
SELECT marca_id, '18% na coleção nova', categoria, 18, inicio, fim, limite_total, limite_por_pessoa, etiquetas, forma, 'NEXO18', id
  FROM oferta WHERE titulo = '15% na coleção nova';

INSERT INTO oferta_loja (oferta_id, loja_id, marca_id)
SELECT o.id, l.id, o.marca_id FROM oferta o JOIN loja l USING (marca_id)
 WHERE NOT EXISTS (SELECT 1 FROM oferta_loja ol WHERE ol.oferta_id = o.id);

INSERT INTO usuario (email, papel, marca_id)
SELECT v.email, 'parceiro', m.id
  FROM (VALUES ('parceiro@mercado.example', 'Mercado Exemplo'), ('parceiro@moda.example', 'Moda Exemplo'),
               ('parceiro@nova.example', 'Marca Nova Exemplo')) AS v (email, marca) JOIN marca m ON m.nome = v.marca;

-- Terceira empresa, com 60 pessoas: a lista do RH passa de uma página e tem todas as situações.
WITH e AS (
  INSERT INTO empresa (nome, cnpj, preco_centavos) VALUES ('Empresa Cedro', 'EXEMPLO0003099', 400) RETURNING id
), u AS (
  INSERT INTO usuario (email, papel, empresa_id)
  SELECT v.nome || '@cedro.example', v.papel::papel_usuario, e.id
    FROM e, (SELECT 'rh', 'rh' UNION ALL SELECT unnest(ARRAY['helena', 'igor', 'julia', 'kaio']), 'colaborador'
             UNION ALL SELECT 'pessoa' || to_char(n, 'FM00'), 'colaborador' FROM generate_series(1, 56) n) AS v (nome, papel)
  RETURNING id, email, papel, empresa_id
)
INSERT INTO colaborador (empresa_id, usuario_id, email, cpf_hmac)
SELECT empresa_id, id, email, convert_to(email, 'UTF8') FROM u WHERE papel = 'colaborador';

-- Quem já ativou a conta, com a mesma versão dos termos que a Ana aceitou em exemplo.sql.
UPDATE colaborador SET situacao = 'ativo', termos_aceitos_em = now(),
       termos_versao = (SELECT termos_versao FROM colaborador WHERE email = 'ana@aurora.example')
 WHERE email IN ('bruno@aurora.example', 'fabio@boreal.example', 'helena@cedro.example', 'igor@cedro.example', 'julia@cedro.example');
UPDATE colaborador SET situacao = 'desligado' WHERE email = 'kaio@cedro.example';
-- Duas pessoas da Cedro sem e-mail, à espera do convite, que já está ligado nas três empresas.
UPDATE colaborador SET usuario_id = NULL, email = NULL WHERE email IN ('pessoa55@cedro.example', 'pessoa56@cedro.example');
DELETE FROM usuario WHERE email IN ('pessoa55@cedro.example', 'pessoa56@cedro.example');
INSERT INTO divulgacao (empresa_id, convite) SELECT id, substr(replace(gen_random_uuid()::text, '-', ''), 1, 20) FROM empresa;
INSERT INTO troca_de_email (colaborador_id, empresa_id, email_novo)
SELECT id, empresa_id, 'julia.nova@cedro.example' FROM colaborador WHERE email = 'julia@cedro.example';

-- Cedro: no último mês a adesão aparece; no anterior, os grupos têm menos de 10 pessoas e o painel esconde os números.
INSERT INTO adesao_mensal (empresa_id, mes, elegiveis, custo_centavos, ativos)
SELECT e.id, f.mes, 60, 24000, CASE WHEN f.mes = (SELECT max(mes) FROM mes_fechado) THEN 24 END
  FROM empresa e, mes_fechado f WHERE e.nome = 'Empresa Cedro';
INSERT INTO relatorio_mensal (empresa_id, mes, categoria, pessoas, cupons_usados, economia_centavos)
SELECT id, (SELECT max(mes) FROM mes_fechado), 'demais', 14, 21, 38750 FROM empresa WHERE nome = 'Empresa Cedro';

-- Bruno já usou o clube: uma promoção ativada, uma resgatada, uma já usada, uma vencida e um histórico de economia.
INSERT INTO cupom (empresa_id, colaborador_id, oferta_id, codigo, desconto_percent, situacao, gerado_em, expira_em, usado_em, loja_id, economia_centavos)
SELECT c.empresa_id, c.id, o.id, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)), o.desconto_percent, v.situacao::situacao_cupom,
       now() - v.ha_dias * interval '1 day', CASE o.forma WHEN 'codigo' THEN o.fim ELSE now() + (1 - v.ha_dias) * interval '1 day' END,
       CASE WHEN v.economia IS NOT NULL THEN now() - v.ha_dias * interval '1 day' + interval '2 hours' END,
       CASE WHEN v.economia IS NOT NULL THEN (SELECT min(ol.loja_id::text)::uuid FROM oferta_loja ol WHERE ol.oferta_id = o.id) END,
       v.economia
  FROM colaborador c,
       (VALUES ('12% em móveis e decoração',    'gerado',  0, NULL), ('15% na coleção nova',        'gerado', 4, NULL),
               ('Ingresso com 40% de desconto', 'usado',   3, 1600), ('10% no pão e no café da manhã', 'usado', 6, 290),
               ('26% em banho e tosa',          'usado',   9, 2340), ('20% em higiene e bem-estar', 'vencido', 5, NULL))
         AS v (titulo, situacao, ha_dias, economia)
  JOIN oferta o ON o.titulo = v.titulo
 WHERE c.email = 'bruno@aurora.example';

-- E juntou cashback em três compras: a mais antiga ele já resgatou, e R$ 23,40 estão no saldo.
INSERT INTO cupom (empresa_id, colaborador_id, oferta_id, codigo, tipo, cashback_percent, situacao, gerado_em, expira_em, usado_em, loja_id,
                   cashback_centavos, resgatado_em)
SELECT c.empresa_id, c.id, o.id, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)), 'cashback', o.cashback_percent, 'usado',
       now() - v.ha_dias * interval '1 day', now() + (1 - v.ha_dias) * interval '1 day', now() - v.ha_dias * interval '1 day' + interval '2 hours',
       ol.loja_id, v.cashback, CASE WHEN v.ha_dias = 20 THEN now() - interval '15 days' END
  FROM colaborador c, oferta o JOIN oferta_loja ol ON ol.oferta_id = o.id, (VALUES (4, 1590), (11, 750), (20, 1200)) AS v (ha_dias, cashback)
 WHERE c.email = 'bruno@aurora.example' AND o.tipo = 'cashback';

-- Duas pessoas tiveram o cupom recusado, e a promoção saiu do ar até a equipe conferir. Depois disso, Bruno pode pegar outro.
WITH recusado AS (
  INSERT INTO cupom (empresa_id, colaborador_id, oferta_id, codigo, desconto_percent, gerado_em, expira_em)
  SELECT c.empresa_id, c.id, o.id, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)), o.desconto_percent,
         now() - interval '2 days', now() - interval '1 day'
    FROM colaborador c, oferta o
   WHERE c.email IN ('bruno@aurora.example', 'fabio@boreal.example') AND o.titulo LIKE '19% em utilidades%'
  RETURNING id, empresa_id, colaborador_id, oferta_id
)
INSERT INTO aviso_do_cupom (cupom_id, empresa_id, colaborador_id, oferta_id, funcionou, loja_id, avisado_em)
SELECT r.id, r.empresa_id, r.colaborador_id, r.oferta_id, false, ol.loja_id, now() - interval '1 day'
  FROM recusado r JOIN oferta_loja ol USING (oferta_id);
UPDATE oferta SET suspensa_em = now() - interval '1 day' WHERE titulo LIKE '19% em utilidades%';

UPDATE oferta o SET emitidos = n.total FROM (SELECT oferta_id, count(*) AS total FROM cupom GROUP BY 1) n WHERE n.oferta_id = o.id;

-- O que não entra no desconto, e quando a equipe conferiu com a loja. As outras ainda não têm o selo ou o ganharam com o uso do Bruno.
UPDATE oferta o SET nao_vale_para = v.nao_vale, conferida_em = now() - v.ha_dias * interval '1 day'
  FROM (VALUES ('15% no almoço', 'Bebidas, sobremesas e feriados.', 1), ('35% no combo da casa', 'Combos infantis e entrega em casa.', 2),
               ('45% no passaporte de um dia', 'Feriados e estacionamento.', 5), ('30% em óculos de grau', 'Lentes de contato e consulta.', 3),
               ('22% em eletroportáteis', 'Celulares e produtos já em oferta.', 6), ('28% na segunda diária', 'Natal, Ano-Novo e Carnaval.', NULL))
       AS v (titulo, nao_vale, ha_dias)
 WHERE o.titulo = v.titulo;

-- O menor preço de algumas, para "até R$ 50" ter resposta. As outras ficam sem preço, como a marca que não informa.
UPDATE oferta o SET preco_inicial_centavos = v.centavos
  FROM (VALUES ('35% no combo da casa', 2590), ('Milk-shake em dobro', 1690), ('Ingresso com 40% de desconto', 1800),
               ('24% na lavagem de edredom', 4500), ('26% em banho e tosa', 5900), ('45% no passaporte de um dia', 8900),
               ('15% na revisão do carro', 21000), ('28% na segunda diária', 26000))
       AS v (titulo, centavos)
 WHERE o.titulo = v.titulo;

-- Favoritos do Bruno. A Burger Exemplo publicou duas promoções depois que ele ligou o aviso.
INSERT INTO favorito_marca (colaborador_id, empresa_id, marca_id, avisar_desde)
SELECT c.id, c.empresa_id, m.id, CASE m.nome WHEN 'Burger Exemplo' THEN now() - interval '5 days' END
  FROM colaborador c, marca m WHERE c.email = 'bruno@aurora.example' AND m.nome IN ('Burger Exemplo', 'Livraria Exemplo');
INSERT INTO favorito_oferta (colaborador_id, empresa_id, oferta_id)
SELECT c.id, c.empresa_id, o.id FROM colaborador c, oferta o
 WHERE c.email = 'bruno@aurora.example' AND o.titulo IN ('45% no passaporte de um dia', '30% em óculos de grau');

-- Lojas pedidas em "Quero esta loja aqui". A última já está no clube, então a equipe não a vê na lista.
INSERT INTO pedido_de_loja (colaborador_id, empresa_id, nome, cidade)
SELECT c.id, c.empresa_id, v.nome, v.cidade
  FROM (VALUES ('bruno@aurora.example', 'Sorveteria Imaginária', 'São Paulo'), ('fabio@boreal.example', 'sorveteria imaginaria', 'São Paulo'),
               ('helena@cedro.example', 'Sorveteria Imaginária', 'Sao Paulo'), ('igor@cedro.example', 'Papelaria Inventada', 'Campinas'),
               ('bruno@aurora.example', 'Papelaria Inventada', 'Campinas'), ('bruno@aurora.example', 'Pet Exemplo', 'Campinas'))
         AS v (email, nome, cidade) JOIN colaborador c ON c.email = v.email;

-- Família do Bruno: Davi já entrou, e um convite espera resposta.
WITH u AS (
  INSERT INTO usuario (email, papel, empresa_id) SELECT 'davi@familia.example', 'colaborador', id FROM empresa WHERE nome = 'Empresa Aurora'
  RETURNING id, email, empresa_id
), f AS (
  INSERT INTO colaborador (empresa_id, titular_id, usuario_id, email, cpf_hmac, situacao, termos_aceitos_em, termos_versao, convite_em)
  SELECT u.empresa_id, b.id, u.id, u.email, convert_to(u.email, 'UTF8'), 'ativo', now(), b.termos_versao, now()
    FROM u, colaborador b WHERE b.email = 'bruno@aurora.example'
  RETURNING id, titular_id, empresa_id
)
INSERT INTO convite_familiar (titular_id, empresa_id, apelido, familiar_id) SELECT titular_id, empresa_id, 'Davi', id FROM f;
INSERT INTO convite_familiar (titular_id, empresa_id, apelido, codigo, expira_em)
SELECT id, empresa_id, 'Mãe', substr(replace(gen_random_uuid()::text, '-', ''), 1, 20), now() + interval '7 days'
  FROM colaborador WHERE email = 'bruno@aurora.example';
