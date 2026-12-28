-- Nexo: esquema inicial do MVP (Postgres 16 ou superior).
-- Valores em centavos, datas em UTC. Ver docs/arquitetura/README.md.

-- Papéis de conexão. Nenhum é dono das tabelas nem ignora RLS.
-- Em produção, cada um recebe LOGIN e senha própria fora deste arquivo.
CREATE ROLE vantae_app   NOLOGIN NOBYPASSRLS;  -- site e MCP, sempre dentro de uma empresa
CREATE ROLE vantae_loja  NOLOGIN NOBYPASSRLS;  -- só valida cupom
CREATE ROLE vantae_admin NOLOGIN NOBYPASSRLS;  -- equipe interna e rotina do relatório
CREATE ROLE vantae_parceiro NOLOGIN NOBYPASSRLS; -- Parceiro, sempre dentro de uma marca
CREATE ROLE vantae_entrada NOLOGIN NOBYPASSRLS; -- entrada por código, antes de saber a empresa

CREATE TYPE situacao_empresa     AS ENUM ('ativa', 'suspensa');
CREATE TYPE papel_usuario        AS ENUM ('colaborador', 'rh', 'admin', 'parceiro');
CREATE TYPE situacao_marca       AS ENUM ('ativa', 'inativa');
CREATE TYPE situacao_colaborador AS ENUM ('convidado', 'ativo', 'desligado');
-- O Parceiro envia (em_analise); a equipe publica ou devolve. Só a publicada aparece e gera cupom.
CREATE TYPE situacao_oferta      AS ENUM ('em_analise', 'devolvida', 'publicada', 'pausada', 'encerrada');
-- cupom: código de cada pessoa, validado no caixa. codigo: um código da própria marca, igual para todos.
CREATE TYPE forma_de_uso         AS ENUM ('cupom', 'codigo');
-- O que a pessoa ganha. Só 'percentual' e 'valor' viram economia em reais; nos outros, conta apenas o uso.
-- 'cashback' é uma simulação: a pessoa paga tudo e junta um saldo fictício. Ver docs/decisoes/0012-cashback-simulado.md.
CREATE TYPE tipo_de_oferta       AS ENUM ('percentual', 'valor', 'leve_pague', 'brinde', 'frete_gratis', 'servico', 'cashback');
CREATE TYPE situacao_cupom       AS ENUM ('gerado', 'usado', 'vencido', 'cancelado');

CREATE TABLE empresa (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome      text NOT NULL,
  -- Sem pontuação. Aceita letras nas 12 primeiras posições, como a Receita emite desde julho de 2026.
  cnpj      text NOT NULL UNIQUE CHECK (cnpj ~ '^[0-9A-Z]{12}[0-9]{2}$'),
  situacao  situacao_empresa NOT NULL DEFAULT 'ativa',
  -- Quanto a empresa paga por pessoa cadastrada, ao mês. Vazio até a equipe informar.
  preco_centavos  int CHECK (preco_centavos > 0)
);

-- Marca inativa some da busca, para de gerar cupom e bloqueia o Parceiro. Cupom já gerado continua valendo.
CREATE TABLE marca (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome      text NOT NULL,
  situacao  situacao_marca NOT NULL DEFAULT 'ativa',
  -- Mesmo formato da empresa. Repete quando uma empresa tem várias marcas; fica vazio até a equipe preencher.
  cnpj      text CHECK (cnpj ~ '^[0-9A-Z]{12}[0-9]{2}$')
);
CREATE UNIQUE INDEX marca_nome ON marca (lower(nome));

CREATE TABLE usuario (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email       text NOT NULL,
  papel       papel_usuario NOT NULL,
  empresa_id  uuid REFERENCES empresa,
  marca_id    uuid REFERENCES marca,
  -- As quatro colunas abaixo são exigidas pela biblioteca de entrada.
  -- O nome é opcional e só a própria pessoa escreve. Sem números, para ninguém guardar um CPF aqui.
  nome              text NOT NULL DEFAULT '' CHECK (length(nome) <= 120 AND nome !~ '[0-9]'),
  email_verificado  boolean NOT NULL DEFAULT true,  -- só o código recebido por e-mail deixa entrar
  criado_em         timestamptz NOT NULL DEFAULT now(),
  atualizado_em     timestamptz NOT NULL DEFAULT now(),
  CHECK (email = lower(email)),
  CHECK ((papel IN ('colaborador', 'rh')) = (empresa_id IS NOT NULL)),
  CHECK ((papel = 'parceiro') = (marca_id IS NOT NULL)),
  UNIQUE (id, empresa_id)
);
CREATE UNIQUE INDEX usuario_email ON usuario (email);

CREATE TABLE colaborador (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id         uuid NOT NULL REFERENCES empresa,
  usuario_id         uuid UNIQUE,
  email              text,            -- vazio: a pessoa informa o dela ao entrar pelo convite da empresa
  convite_em         timestamptz,     -- entrou pelo convite, ou o RH refez a entrada: cupom anterior não aparece para ela
  cpf_hmac           bytea NOT NULL,  -- HMAC com chave fora do banco; hash simples de CPF é reversível
  matricula          text CHECK (matricula ~ '^[0-9A-Z][0-9A-Z.-]{0,19}$'),  -- número da pessoa na empresa; opcional
  situacao           situacao_colaborador NOT NULL DEFAULT 'convidado',
  termos_aceitos_em  timestamptz,
  troca_avisada_em   timestamptz,     -- última mensagem sobre troca de e-mail: no máximo uma por dia
  termos_versao      text,            -- qual texto a pessoa leu; ver src/termos/texto.ts
  titular_id         uuid CHECK (titular_id <> id),  -- preenchido: é familiar deste funcionário, e o RH não vê a linha
  UNIQUE (id, empresa_id),
  FOREIGN KEY (titular_id, empresa_id) REFERENCES colaborador (id, empresa_id),
  FOREIGN KEY (usuario_id, empresa_id) REFERENCES usuario (id, empresa_id),
  CHECK (situacao <> 'ativo' OR termos_aceitos_em IS NOT NULL),
  CHECK (usuario_id IS NULL OR email IS NOT NULL),
  CHECK ((termos_aceitos_em IS NULL) = (termos_versao IS NULL))
);

-- Importar a mesma lista duas vezes não duplica ninguém. São dois índices para o cadastro do RH não esbarrar em um
-- familiar: a resposta contaria ao RH que a pessoa é da família de alguém.
CREATE UNIQUE INDEX colaborador_cpf ON colaborador (empresa_id, cpf_hmac) WHERE titular_id IS NULL;
CREATE UNIQUE INDEX colaborador_matricula ON colaborador (empresa_id, matricula);
CREATE UNIQUE INDEX familiar_cpf ON colaborador (empresa_id, cpf_hmac) WHERE titular_id IS NOT NULL;
CREATE INDEX familiares_do_titular ON colaborador (titular_id) WHERE titular_id IS NOT NULL;

-- Convite de um funcionário para um familiar. Vale para uma pessoa só. Depois da entrada, a linha liga os dois.
CREATE TABLE convite_familiar (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titular_id       uuid NOT NULL,
  empresa_id       uuid NOT NULL,
  -- Como o funcionário reconhece a pessoa na lista. Sem números, para ninguém guardar um CPF ou telefone aqui.
  apelido          text NOT NULL CHECK (length(apelido) BETWEEN 1 AND 40 AND apelido !~ '[0-9]'),
  codigo           text UNIQUE CHECK (codigo ~ '^[0-9a-f]{20}$'),  -- vazio depois da entrada
  expira_em        timestamptz,
  prova            bytea CHECK (octet_length(prova) = 32),  -- HMAC do CPF, do e-mail e do código enviado a ele
  prova_expira_em  timestamptz,
  familiar_id      uuid UNIQUE,
  criado_em        timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (titular_id, empresa_id) REFERENCES colaborador (id, empresa_id) ON DELETE CASCADE,
  FOREIGN KEY (familiar_id, empresa_id) REFERENCES colaborador (id, empresa_id) ON DELETE CASCADE,
  CHECK ((codigo IS NULL) = (familiar_id IS NOT NULL)),
  CHECK ((codigo IS NULL) = (expira_em IS NULL))
);
CREATE INDEX convite_do_titular ON convite_familiar (titular_id);

-- O RH pediu outro e-mail para quem já tem acesso. Só vale depois que a pessoa entra com o atual e confirma.
CREATE TABLE troca_de_email (
  colaborador_id  uuid PRIMARY KEY,
  empresa_id      uuid NOT NULL,
  email_novo      text NOT NULL CHECK (email_novo = lower(email_novo)),
  pedida_em       timestamptz NOT NULL DEFAULT now(),
  avisada_em      timestamptz,  -- vazio até a mensagem sair para o e-mail atual
  FOREIGN KEY (colaborador_id, empresa_id) REFERENCES colaborador (id, empresa_id) ON DELETE CASCADE
);

-- Como o RH divulga o clube. O convite é um só para a empresa inteira e pode ficar em um cartaz: sozinho, não dá acesso.
CREATE TABLE divulgacao (
  empresa_id   uuid PRIMARY KEY REFERENCES empresa,
  convite      text UNIQUE CHECK (convite ~ '^[0-9a-f]{20}$'),  -- vazio: desligado
  lembrete_em  timestamptz                                      -- no máximo um lembrete por semana
);

-- Ligação com o sistema de folha: ele envia a lista por conta própria, com uma chave que só vale para esta empresa.
-- Trocar a chave troca também o id, que assina a auditoria.
CREATE TABLE ligacao_da_folha (
  empresa_id     uuid PRIMARY KEY REFERENCES empresa,
  id             uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  chave          bytea NOT NULL UNIQUE CHECK (octet_length(chave) = 32),  -- resumo da chave, que aparece uma vez só na tela
  criada_em      timestamptz NOT NULL DEFAULT now(),
  -- O último envio, só em números.
  recebida_em    timestamptz,
  novas          int NOT NULL DEFAULT 0,
  atualizadas    int NOT NULL DEFAULT 0,
  desligadas     int NOT NULL DEFAULT 0,
  com_erro       int NOT NULL DEFAULT 0
);

-- Login da própria empresa (OpenID Connect). Só a equipe liga, depois de conferir que os domínios são da empresa.
CREATE TABLE login_da_empresa (
  empresa_id       uuid PRIMARY KEY REFERENCES empresa,
  emissor          text NOT NULL CHECK (length(emissor) <= 300),
  cliente          text NOT NULL CHECK (length(cliente) BETWEEN 1 AND 300),
  segredo_cifrado  bytea NOT NULL,  -- chave fora do banco; ver src/login-da-empresa/cifra.ts
  obrigatorio      boolean NOT NULL DEFAULT false  -- sem código por e-mail nos domínios abaixo
);
-- Um domínio é de uma empresa só: o login dela não abre conta de mais ninguém.
CREATE TABLE dominio_do_login (
  dominio     text PRIMARY KEY CHECK (dominio = lower(dominio) AND length(dominio) <= 253),
  empresa_id  uuid NOT NULL REFERENCES login_da_empresa ON DELETE CASCADE
);

-- Quem digitou o CPF e o próprio e-mail no convite e ainda não digitou o código recebido. Vale por 10 minutos.
CREATE TABLE entrada_por_convite (
  colaborador_id  uuid NOT NULL,
  empresa_id      uuid NOT NULL,
  email           text NOT NULL CHECK (email = lower(email)),
  codigo          bytea NOT NULL CHECK (octet_length(codigo) = 32),  -- HMAC do código
  expira_em       timestamptz NOT NULL,
  PRIMARY KEY (colaborador_id, email),
  FOREIGN KEY (colaborador_id, empresa_id) REFERENCES colaborador (id, empresa_id) ON DELETE CASCADE
);

-- O que a pessoa escreve sobre si, tudo opcional. Só ela muda. O RH da empresa dela lê, depois que ela aceita os termos
-- que dizem isso. Tudo passa pelas funções do perfil: nenhum papel tem permissão aqui.
CREATE TABLE perfil (
  usuario_id   uuid PRIMARY KEY REFERENCES usuario ON DELETE CASCADE,
  telefone     text NOT NULL DEFAULT '' CHECK (telefone ~ '^([0-9]{10,11})?$'),
  cep          text NOT NULL DEFAULT '' CHECK (cep ~ '^([0-9]{8})?$'),
  rua          text NOT NULL DEFAULT '' CHECK (length(rua) <= 120),
  numero       text NOT NULL DEFAULT '' CHECK (length(numero) <= 10),
  complemento  text NOT NULL DEFAULT '' CHECK (length(complemento) <= 120),
  bairro       text NOT NULL DEFAULT '' CHECK (length(bairro) <= 120),
  cidade       text NOT NULL DEFAULT '' CHECK (length(cidade) <= 120),
  uf           text NOT NULL DEFAULT '' CHECK (uf ~ '^([A-Z]{2})?$'),
  cpf_cifrado  bytea CHECK (octet_length(cpf_cifrado) = 39),  -- cifrado com chave fora do banco; ver src/perfil/cifra.ts
  foto         bytea CHECK (octet_length(foto) <= 200000),    -- JPEG já reduzido no aparelho da pessoa
  mudado_em    timestamptz NOT NULL DEFAULT now(),
  conferido_em timestamptz                                    -- quando o RH validou; qualquer mudança apaga
);

-- Pedido da própria pessoa para trocar de e-mail. Vale por 10 minutos e 5 palpites.
CREATE TABLE troca_do_proprio_email (
  usuario_id  uuid PRIMARY KEY REFERENCES usuario ON DELETE CASCADE,
  email_novo  text NOT NULL CHECK (email_novo = lower(email_novo)),
  codigos     bytea NOT NULL CHECK (octet_length(codigos) = 32),  -- HMAC dos dois códigos juntos
  expira_em   timestamptz NOT NULL,
  erros       int NOT NULL DEFAULT 0
);

CREATE TABLE loja (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  marca_id     uuid NOT NULL REFERENCES marca,
  nome         text NOT NULL,
  cidade       text NOT NULL,
  codigo_hash  text NOT NULL UNIQUE,   -- HMAC do código do atendente, nunca em texto puro
  UNIQUE (id, marca_id)
);
CREATE UNIQUE INDEX loja_nome ON loja (marca_id, lower(nome), lower(cidade));

-- Uma imagem nunca muda: trocar cria outra, e o endereço antigo deixa de existir.
CREATE TABLE imagem_da_oferta (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  marca_id  uuid NOT NULL REFERENCES marca,
  jpeg      bytea NOT NULL CHECK (octet_length(jpeg) <= 300000),  -- já reduzida no aparelho do Parceiro
  UNIQUE (id, marca_id)
);

CREATE TABLE oferta (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  marca_id           uuid NOT NULL REFERENCES marca,
  titulo             text NOT NULL,
  categoria          text NOT NULL,
  tipo               tipo_de_oferta NOT NULL DEFAULT 'percentual',
  -- Cada tipo preenche só as suas colunas; frete grátis não preenche nenhuma.
  desconto_percent   int CHECK (desconto_percent BETWEEN 1 AND 100),
  desconto_centavos  int CHECK (desconto_centavos > 0),
  leve               int CHECK (leve BETWEEN 2 AND 99),
  pague              int CHECK (pague >= 1),
  beneficio          text CHECK (length(beneficio) BETWEEN 1 AND 80),
  cashback_percent   int CHECK (cashback_percent BETWEEN 1 AND 100),
  inicio             timestamptz NOT NULL,
  fim                timestamptz NOT NULL,
  limite_total       int NOT NULL CHECK (limite_total > 0),
  limite_por_pessoa  int NOT NULL CHECK (limite_por_pessoa > 0),
  emitidos           int NOT NULL DEFAULT 0,
  situacao           situacao_oferta NOT NULL DEFAULT 'em_analise',
  motivo_devolucao   text,
  publicada_em       timestamptz,             -- primeira vez no ar; retomar uma pausa não faz dela uma novidade
  envio              int NOT NULL DEFAULT 1,  -- sobe a cada reenvio: a equipe só aprova a versão que leu
  descricao          text NOT NULL DEFAULT '' CHECK (length(descricao) <= 1000),
  nao_vale_para      text NOT NULL DEFAULT '' CHECK (length(nao_vale_para) <= 300),  -- em destaque ao lado do botão
  preco_inicial_centavos int CHECK (preco_inicial_centavos > 0),  -- o menor valor que a pessoa paga, já com a vantagem. NULL: a marca não informou
  etiquetas          text[] NOT NULL DEFAULT '{}' CHECK (cardinality(etiquetas) <= 8),
  imagem_id          uuid,
  imagem_descricao   text NOT NULL DEFAULT '' CHECK (length(imagem_descricao) <= 200),
  forma              forma_de_uso NOT NULL DEFAULT 'cupom',
  codigo_promocional text CHECK (length(codigo_promocional) BETWEEN 3 AND 30),
  publica            boolean NOT NULL DEFAULT false,  -- também abre para quem não entrou, e os buscadores a encontram
  titulo_busca       text NOT NULL DEFAULT '' CHECK (length(titulo_busca) <= 60),
  descricao_busca    text NOT NULL DEFAULT '' CHECK (length(descricao_busca) <= 160),
  -- Mudança pedida em uma promoção já aprovada. A que está no ar só muda quando a equipe aprova; ver aplicar_edicao.
  edicao_de          uuid UNIQUE,
  conferida_em       timestamptz,  -- a equipe conferiu com a loja; o selo também conta uso aceito, ver ultima_conferencia
  alterada_em        timestamptz,  -- última edição aplicada: o que foi conferido antes dela não vale para o selo
  -- Fora do ar porque lojas recusaram cupons. É independente da pausa, para o Parceiro não desfazer; ver conferir_oferta.
  suspensa_em        timestamptz,
  FOREIGN KEY (imagem_id, marca_id) REFERENCES imagem_da_oferta (id, marca_id),
  FOREIGN KEY (edicao_de, marca_id) REFERENCES oferta (id, marca_id),
  CHECK ((tipo = 'percentual') = (desconto_percent IS NOT NULL)),
  CHECK ((tipo = 'valor') = (desconto_centavos IS NOT NULL)),
  CHECK ((tipo = 'leve_pague') = (leve IS NOT NULL) AND (tipo = 'leve_pague') = (pague IS NOT NULL) AND pague < leve),
  CHECK ((tipo IN ('brinde', 'servico')) = (beneficio IS NOT NULL)),
  CHECK ((tipo = 'cashback') = (cashback_percent IS NOT NULL)),
  CHECK (tipo <> 'cashback' OR forma = 'cupom'),  -- sem o caixa, não há valor da compra para calcular
  CHECK (edicao_de IS NULL OR situacao IN ('em_analise', 'devolvida')),
  CHECK ((forma = 'codigo') = (codigo_promocional IS NOT NULL)),
  CHECK ((situacao = 'devolvida') = (motivo_devolucao IS NOT NULL)),
  CHECK (fim > inicio),
  CHECK (emitidos BETWEEN 0 AND limite_total),
  UNIQUE (id, marca_id)
);
CREATE INDEX oferta_imagem ON oferta (imagem_id);

-- Em quais lojas a oferta vale. A cidade da oferta vem daqui.
CREATE TABLE oferta_loja (
  oferta_id  uuid NOT NULL,
  loja_id    uuid NOT NULL,
  marca_id   uuid NOT NULL,
  removida_em timestamptz,  -- a loja saiu em uma edição: só vale para cupom gerado antes disso
  PRIMARY KEY (oferta_id, loja_id),
  FOREIGN KEY (oferta_id, marca_id) REFERENCES oferta (id, marca_id),
  FOREIGN KEY (loja_id, marca_id)   REFERENCES loja (id, marca_id)
);

CREATE TABLE cupom (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id         uuid NOT NULL,
  colaborador_id     uuid NOT NULL,
  oferta_id          uuid NOT NULL REFERENCES oferta,
  codigo             text NOT NULL UNIQUE,
  -- O prometido ao gerar, igual à oferta naquela hora: editar a promoção não muda.
  tipo               tipo_de_oferta NOT NULL DEFAULT 'percentual',
  desconto_percent   int CHECK (desconto_percent BETWEEN 1 AND 100),
  desconto_centavos  int CHECK (desconto_centavos > 0),
  leve               int CHECK (leve BETWEEN 2 AND 99),
  pague              int CHECK (pague >= 1),
  beneficio          text CHECK (length(beneficio) BETWEEN 1 AND 80),
  cashback_percent   int CHECK (cashback_percent BETWEEN 1 AND 100),
  situacao           situacao_cupom NOT NULL DEFAULT 'gerado',
  gerado_em          timestamptz NOT NULL DEFAULT now(),
  expira_em          timestamptz NOT NULL,
  usado_em           timestamptz,
  loja_id            uuid,
  economia_centavos  int CHECK (economia_centavos >= 0),
  cashback_centavos  int CHECK (cashback_centavos >= 0),
  resgatado_em       timestamptz,  -- vazio: o cashback ainda está no saldo. O resgate é simulado, ver resgatar_cashback
  FOREIGN KEY (colaborador_id, empresa_id) REFERENCES colaborador (id, empresa_id),
  FOREIGN KEY (oferta_id, loja_id) REFERENCES oferta_loja (oferta_id, loja_id),
  CHECK ((tipo = 'percentual') = (desconto_percent IS NOT NULL)),
  CHECK ((tipo = 'valor') = (desconto_centavos IS NOT NULL)),
  CHECK ((tipo = 'leve_pague') = (leve IS NOT NULL) AND (tipo = 'leve_pague') = (pague IS NOT NULL) AND pague < leve),
  CHECK ((tipo IN ('brinde', 'servico')) = (beneficio IS NOT NULL)),
  CHECK ((tipo = 'cashback') = (cashback_percent IS NOT NULL)),
  CHECK ((cashback_centavos IS NOT NULL) = (situacao = 'usado' AND tipo = 'cashback')),
  CHECK (resgatado_em IS NULL OR cashback_centavos > 0),
  CHECK ((situacao = 'usado') = (usado_em IS NOT NULL AND loja_id IS NOT NULL)),
  CHECK ((economia_centavos IS NOT NULL) = (situacao = 'usado' AND tipo IN ('percentual', 'valor')))
);
-- Dois cliques simultâneos geram um só cupom em aberto.
CREATE UNIQUE INDEX cupom_um_aberto ON cupom (oferta_id, colaborador_id) WHERE situacao = 'gerado';

CREATE INDEX cupom_ultimo_uso ON cupom (oferta_id, usado_em DESC) WHERE situacao = 'usado';

-- Resposta a "Funcionou na loja?". Uma por cupom. A equipe só recebe a contagem; ver recusas_abertas.
CREATE TABLE aviso_do_cupom (
  cupom_id        uuid PRIMARY KEY REFERENCES cupom ON DELETE CASCADE,
  empresa_id      uuid NOT NULL,
  colaborador_id  uuid NOT NULL,
  oferta_id       uuid NOT NULL REFERENCES oferta,
  funcionou       boolean NOT NULL,
  loja_id         uuid REFERENCES loja,  -- só na recusa; vazio se a pessoa não lembra
  avisado_em      timestamptz NOT NULL DEFAULT now(),
  conferido_em    timestamptz,           -- a equipe conferiu a recusa com a loja
  novo_cupom_id   uuid UNIQUE REFERENCES cupom,  -- o cupom dado no lugar do recusado, uma vez por promoção
  FOREIGN KEY (colaborador_id, empresa_id) REFERENCES colaborador (id, empresa_id),
  CHECK (NOT funcionou OR (loja_id IS NULL AND conferido_em IS NULL)),
  CHECK (novo_cupom_id IS NULL OR conferido_em IS NOT NULL)
);
CREATE INDEX aviso_da_oferta ON aviso_do_cupom (oferta_id, avisado_em);
CREATE UNIQUE INDEX aviso_um_novo_cupom ON aviso_do_cupom (oferta_id, colaborador_id) WHERE novo_cupom_id IS NOT NULL;

-- O que a pessoa marcou. Só ela vê: diz do que ela gosta, e o RH não pode saber.
CREATE TABLE favorito_oferta (
  colaborador_id  uuid NOT NULL,
  empresa_id      uuid NOT NULL,
  oferta_id       uuid NOT NULL REFERENCES oferta ON DELETE CASCADE,
  criado_em       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (colaborador_id, oferta_id),
  FOREIGN KEY (colaborador_id, empresa_id) REFERENCES colaborador (id, empresa_id) ON DELETE CASCADE
);
CREATE TABLE favorito_marca (
  colaborador_id  uuid NOT NULL,
  empresa_id      uuid NOT NULL,
  marca_id        uuid NOT NULL REFERENCES marca ON DELETE CASCADE,
  avisar_desde    timestamptz,  -- vazio: sem avisos. É novidade a promoção que entrou no ar depois disto
  PRIMARY KEY (colaborador_id, marca_id),
  FOREIGN KEY (colaborador_id, empresa_id) REFERENCES colaborador (id, empresa_id) ON DELETE CASCADE
);

-- Compara nomes digitados por pessoas diferentes: "McDonald's" e "Mc Donalds" dão no mesmo.
CREATE FUNCTION chave_do_nome(p_nome text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT regexp_replace(translate(lower(p_nome), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]', '', 'g')
$$;

-- "Quero esta loja aqui". A pessoa vê os próprios pedidos; a equipe vê só o nome, a cidade e a contagem; o RH não vê nada.
CREATE TABLE pedido_de_loja (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  colaborador_id  uuid NOT NULL,
  empresa_id      uuid NOT NULL,
  -- Com menos de 8 números, para ninguém guardar um CPF ou telefone aqui.
  nome            text NOT NULL CHECK (length(nome) <= 120 AND length(regexp_replace(nome, '[^0-9]', '', 'g')) < 8),
  cidade          text NOT NULL CHECK (length(cidade) <= 120 AND cidade !~ '[0-9]'),
  chave_nome      text NOT NULL GENERATED ALWAYS AS (chave_do_nome(nome)) STORED CHECK (chave_nome <> ''),
  chave_cidade    text NOT NULL GENERATED ALWAYS AS (chave_do_nome(cidade)) STORED CHECK (chave_cidade <> ''),
  criado_em       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (colaborador_id, chave_nome, chave_cidade),  -- pedir de novo não conta duas vezes
  FOREIGN KEY (colaborador_id, empresa_id) REFERENCES colaborador (id, empresa_id) ON DELETE CASCADE
);

-- Aparelhos em que a pessoa ligou os avisos. O endereço é do serviço de avisos do navegador (Google, Mozilla, Apple, Microsoft).
CREATE TABLE aparelho_com_aviso (
  colaborador_id  uuid NOT NULL,
  empresa_id      uuid NOT NULL,
  endereco        text NOT NULL CHECK (endereco LIKE 'https://%' AND length(endereco) <= 1000),
  ligado_em       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (colaborador_id, endereco),
  FOREIGN KEY (colaborador_id, empresa_id) REFERENCES colaborador (id, empresa_id) ON DELETE CASCADE
);
-- Os dois últimos avisos de cada pessoa bastam para o limite de dois por semana. Desligar e ligar de novo não o zera.
CREATE TABLE aviso_enviado (
  colaborador_id  uuid PRIMARY KEY,
  empresa_id      uuid NOT NULL,
  ultimo          timestamptz NOT NULL,
  penultimo       timestamptz,
  FOREIGN KEY (colaborador_id, empresa_id) REFERENCES colaborador (id, empresa_id) ON DELETE CASCADE
);

-- Uso e economia que o RH enxerga. O banco recusa grupo com menos de 10 pessoas.
CREATE TABLE relatorio_mensal (
  empresa_id         uuid NOT NULL REFERENCES empresa,
  mes                date NOT NULL CHECK (extract(day FROM mes) = 1),
  categoria          text NOT NULL,
  pessoas            int NOT NULL CHECK (pessoas >= 10),
  cupons_usados      int NOT NULL,
  economia_centavos  bigint NOT NULL,
  PRIMARY KEY (empresa_id, mes, categoria)
);

-- Adesão no fechamento do mês: quem tinha direito e quem ativou a conta.
CREATE TABLE adesao_mensal (
  empresa_id  uuid NOT NULL REFERENCES empresa,
  mes         date NOT NULL CHECK (extract(day FROM mes) = 1),
  elegiveis   int NOT NULL CHECK (elegiveis >= 10),
  ativos      int CHECK (ativos BETWEEN 10 AND elegiveis - 10),  -- NULL: menos de 10 ativaram, ou faltam menos de 10
  custo_centavos bigint CHECK (custo_centavos > 0),  -- pessoas x preço no fechamento. NULL: a equipe não tinha informado o preço
  PRIMARY KEY (empresa_id, mes)
);

-- Mês fechado não é recalculado: fechar de novo, mais tarde, mudaria a adesão que o RH já viu.
CREATE TABLE mes_fechado (
  mes         date PRIMARY KEY CHECK (extract(day FROM mes) = 1),
  fechado_em  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE registro_auditoria (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ocorrido_em timestamptz NOT NULL DEFAULT now(),
  empresa_id  uuid,
  -- Só papel e id interno. O formato impede gravar e-mail ou CPF por engano.
  ator        text NOT NULL CHECK (ator ~ '^(sistema|(admin|rh|folha|colaborador|parceiro|loja):[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$'),
  acao        text NOT NULL CHECK (acao IN (
                'empresa.editada', 'empresa.suspensa', 'empresa.reativada', 'marca.editada', 'loja.editada',
                'acesso.dado', 'acesso.retirado', 'acesso.link_criado', 'acesso.senha_criada',
                'empresa.cadastrada', 'marca.cadastrada', 'marca.inativada', 'marca.reativada',
                'loja.cadastrada', 'loja.codigo_trocado',
                'folha.ligada', 'folha.trocada', 'folha.desligada', 'login.ligado', 'login.desligado',
                'convite.ligado', 'convite.trocado', 'convite.desligado', 'colaborador.lembrete',
                'colaborador.entrou_pelo_convite', 'colaborador.convite_refeito',
                'colaborador.importacao', 'colaborador.desligado', 'colaborador.reativado', 'colaborador.cpf_corrigido', 'colaborador.perfil_conferido',
                'familiar.convidado', 'familiar.convite_cancelado', 'familiar.entrou', 'familiar.removido',
                'usuario.email_trocado', 'colaborador.troca_pedida', 'colaborador.troca_recusada', 'colaborador.email_trocado',
                'oferta.em_analise', 'oferta.devolvida', 'oferta.publicada', 'oferta.pausada', 'oferta.encerrada',
                'oferta.alterada', 'oferta.suspensa', 'oferta.conferida',
                'cupom.gerado', 'cupom.usado', 'cupom.recusado', 'cashback.resgatado',
                'assistente.promocoes', 'assistente.relatorio')),
  alvo_id     uuid,
  quantidade  int CHECK (quantidade >= 0)  -- pessoas em uma importação
);

-- Contexto da requisição, definido por transação com set_config(..., true).
-- Sem contexto, as funções devolvem NULL e nenhuma linha aparece.
CREATE FUNCTION ctx_empresa() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.empresa_id', true), '')::uuid $$;
CREATE FUNCTION ctx_marca() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.marca_id', true), '')::uuid $$;
CREATE FUNCTION ctx_colaborador() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('app.colaborador_id', true), '')::uuid $$;
CREATE FUNCTION ctx_papel() RETURNS text LANGUAGE sql STABLE AS
  $$ SELECT current_setting('app.papel', true) $$;
-- Quem assina a auditoria. Papel sem usuário devolve NULL, e o registro é recusado.
CREATE FUNCTION ctx_ator() RETURNS text LANGUAGE sql STABLE AS
  $$ SELECT CASE WHEN coalesce(ctx_papel(), '') = '' THEN 'sistema'
                 ELSE ctx_papel() || ':' || nullif(current_setting('app.usuario_id', true), '') END $$;

ALTER TABLE empresa            ENABLE ROW LEVEL SECURITY;
ALTER TABLE usuario            ENABLE ROW LEVEL SECURITY;
ALTER TABLE colaborador        ENABLE ROW LEVEL SECURITY;
ALTER TABLE troca_de_email     ENABLE ROW LEVEL SECURITY;
ALTER TABLE convite_familiar   ENABLE ROW LEVEL SECURITY;
ALTER TABLE divulgacao         ENABLE ROW LEVEL SECURITY;
ALTER TABLE ligacao_da_folha   ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_da_empresa   ENABLE ROW LEVEL SECURITY;
ALTER TABLE dominio_do_login   ENABLE ROW LEVEL SECURITY;
ALTER TABLE entrada_por_convite ENABLE ROW LEVEL SECURITY;
ALTER TABLE perfil             ENABLE ROW LEVEL SECURITY;
ALTER TABLE troca_do_proprio_email ENABLE ROW LEVEL SECURITY;
ALTER TABLE cupom              ENABLE ROW LEVEL SECURITY;
ALTER TABLE aviso_do_cupom     ENABLE ROW LEVEL SECURITY;
ALTER TABLE favorito_oferta    ENABLE ROW LEVEL SECURITY;
ALTER TABLE favorito_marca     ENABLE ROW LEVEL SECURITY;
ALTER TABLE pedido_de_loja     ENABLE ROW LEVEL SECURITY;
ALTER TABLE aparelho_com_aviso ENABLE ROW LEVEL SECURITY;
ALTER TABLE aviso_enviado      ENABLE ROW LEVEL SECURITY;
ALTER TABLE relatorio_mensal   ENABLE ROW LEVEL SECURITY;
ALTER TABLE adesao_mensal      ENABLE ROW LEVEL SECURITY;
ALTER TABLE mes_fechado        ENABLE ROW LEVEL SECURITY;
ALTER TABLE registro_auditoria ENABLE ROW LEVEL SECURITY;
ALTER TABLE marca              ENABLE ROW LEVEL SECURITY;
ALTER TABLE loja               ENABLE ROW LEVEL SECURITY;
ALTER TABLE oferta             ENABLE ROW LEVEL SECURITY;
ALTER TABLE oferta_loja        ENABLE ROW LEVEL SECURITY;
ALTER TABLE imagem_da_oferta   ENABLE ROW LEVEL SECURITY;

CREATE POLICY app_empresa ON empresa FOR SELECT TO vantae_app USING (id = ctx_empresa());
-- O RH não alcança os familiares: nem o acesso, nem o cadastro, nem quem convidou.
CREATE POLICY app_usuario ON usuario FOR SELECT TO vantae_app
  USING (empresa_id = ctx_empresa() AND ctx_papel() = 'rh'
         AND (papel = 'rh' OR EXISTS (SELECT 1 FROM colaborador c WHERE c.usuario_id = usuario.id)));  -- passa pela política abaixo
-- A folha faz o que o RH faz na lista de pessoas, e nada além disso.
CREATE POLICY app_colaborador ON colaborador TO vantae_app
  USING (empresa_id = ctx_empresa() AND ((ctx_papel() IN ('rh', 'folha') AND titular_id IS NULL) OR id = ctx_colaborador()));
CREATE POLICY app_convite_familiar ON convite_familiar FOR SELECT TO vantae_app
  USING (empresa_id = ctx_empresa() AND ctx_papel() = 'colaborador' AND titular_id = ctx_colaborador());
CREATE POLICY app_troca_de_email ON troca_de_email TO vantae_app
  USING (empresa_id = ctx_empresa() AND (ctx_papel() IN ('rh', 'folha') OR colaborador_id = ctx_colaborador()));
CREATE POLICY app_folha ON ligacao_da_folha TO vantae_app USING (empresa_id = ctx_empresa() AND ctx_papel() IN ('rh', 'folha'));
CREATE POLICY app_divulgacao ON divulgacao TO vantae_app USING (empresa_id = ctx_empresa() AND ctx_papel() = 'rh');
-- Cupom é da pessoa: o RH não lê nenhuma linha, nem da própria empresa.
-- Se o RH refez a entrada, quem entra agora não vê o que a conta anterior usou.
CREATE POLICY app_cupom ON cupom TO vantae_app
  USING (empresa_id = ctx_empresa() AND ctx_papel() = 'colaborador' AND colaborador_id = ctx_colaborador()
         AND gerado_em >= (SELECT coalesce(convite_em, '-infinity') FROM colaborador WHERE id = ctx_colaborador()));
CREATE POLICY app_aviso_do_cupom ON aviso_do_cupom TO vantae_app
  USING (empresa_id = ctx_empresa() AND ctx_papel() = 'colaborador' AND colaborador_id = ctx_colaborador());
CREATE POLICY app_favorito_oferta ON favorito_oferta TO vantae_app
  USING (empresa_id = ctx_empresa() AND ctx_papel() = 'colaborador' AND colaborador_id = ctx_colaborador());
CREATE POLICY app_favorito_marca ON favorito_marca TO vantae_app
  USING (empresa_id = ctx_empresa() AND ctx_papel() = 'colaborador' AND colaborador_id = ctx_colaborador());
CREATE POLICY app_pedido_de_loja ON pedido_de_loja TO vantae_app
  USING (empresa_id = ctx_empresa() AND ctx_papel() = 'colaborador' AND colaborador_id = ctx_colaborador());
CREATE POLICY app_aparelho ON aparelho_com_aviso TO vantae_app
  USING (empresa_id = ctx_empresa() AND ctx_papel() = 'colaborador' AND colaborador_id = ctx_colaborador());
CREATE POLICY app_aviso_enviado ON aviso_enviado FOR SELECT TO vantae_app
  USING (empresa_id = ctx_empresa() AND ctx_papel() = 'colaborador' AND colaborador_id = ctx_colaborador());
CREATE POLICY app_relatorio ON relatorio_mensal FOR SELECT TO vantae_app
  USING (empresa_id = ctx_empresa() AND ctx_papel() = 'rh');
CREATE POLICY app_adesao ON adesao_mensal FOR SELECT TO vantae_app
  USING (empresa_id = ctx_empresa() AND ctx_papel() = 'rh');
CREATE POLICY app_auditoria ON registro_auditoria FOR INSERT TO vantae_app
  WITH CHECK (empresa_id = ctx_empresa());
-- Catálogo: igual para todas as empresas, mas só de marca ativa e com promoção aprovada.
-- As subconsultas passam pelas políticas de marca e de oferta.
-- Quem não entrou no site só alcança a promoção que o Parceiro marcou como pública.
CREATE POLICY app_marca ON marca FOR SELECT TO vantae_app USING (situacao = 'ativa');
CREATE POLICY app_loja ON loja FOR SELECT TO vantae_app
  USING (EXISTS (SELECT 1 FROM marca m WHERE m.id = marca_id));
-- O SELECT em volta do contexto faz o banco lê-lo uma vez por consulta, e não uma por linha.
CREATE POLICY app_oferta ON oferta TO vantae_app
  USING (situacao = 'publicada' AND suspensa_em IS NULL AND (publica OR (SELECT ctx_empresa() IS NOT NULL))
         AND EXISTS (SELECT 1 FROM marca m WHERE m.id = marca_id));
CREATE POLICY app_oferta_loja ON oferta_loja FOR SELECT TO vantae_app
  USING (removida_em IS NULL AND oferta_id IN (SELECT id FROM oferta));  -- com IN, o banco lê as ofertas uma vez só
CREATE POLICY app_imagem ON imagem_da_oferta FOR SELECT TO vantae_app
  USING (EXISTS (SELECT 1 FROM oferta o WHERE o.imagem_id = imagem_da_oferta.id));
-- O Parceiro só alcança a própria marca. Não tem permissão em empresa, usuário, colaborador nem cupom.
CREATE POLICY parceiro_marca ON marca FOR SELECT TO vantae_parceiro USING (id = ctx_marca());
CREATE POLICY parceiro_loja ON loja TO vantae_parceiro USING (marca_id = ctx_marca());
CREATE POLICY parceiro_oferta ON oferta TO vantae_parceiro USING (marca_id = ctx_marca());
CREATE POLICY parceiro_oferta_loja ON oferta_loja TO vantae_parceiro USING (marca_id = ctx_marca());
CREATE POLICY parceiro_imagem ON imagem_da_oferta TO vantae_parceiro USING (marca_id = ctx_marca());
CREATE POLICY parceiro_auditoria ON registro_auditoria FOR INSERT TO vantae_parceiro WITH CHECK (empresa_id IS NULL);
CREATE POLICY loja_loja        ON loja        FOR SELECT TO vantae_loja USING (true);
CREATE POLICY loja_oferta      ON oferta      FOR SELECT TO vantae_loja USING (true);
CREATE POLICY loja_oferta_loja ON oferta_loja FOR SELECT TO vantae_loja USING (true);
CREATE POLICY loja_cupom ON cupom TO vantae_loja USING (true);
CREATE POLICY loja_auditoria ON registro_auditoria FOR INSERT TO vantae_loja WITH CHECK (true);
CREATE POLICY admin_empresa     ON empresa            TO vantae_admin USING (true);
CREATE POLICY admin_usuario     ON usuario            TO vantae_admin USING (true);
-- Quem é funcionário só perde o acesso pelo RH, e ninguém da equipe retira o próprio: sempre sobra um Admin.
CREATE POLICY admin_retira_acesso ON usuario AS RESTRICTIVE FOR DELETE TO vantae_admin
  USING (papel <> 'colaborador' AND id <> nullif(current_setting('app.usuario_id', true), '')::uuid);
CREATE POLICY admin_colaborador ON colaborador        TO vantae_admin USING (true);
CREATE POLICY admin_cupom       ON cupom              TO vantae_admin USING (true);
CREATE POLICY admin_relatorio   ON relatorio_mensal   TO vantae_admin USING (true);
CREATE POLICY admin_adesao      ON adesao_mensal      TO vantae_admin USING (true);
CREATE POLICY admin_mes_fechado ON mes_fechado       TO vantae_admin USING (true);
CREATE POLICY admin_marca       ON marca              TO vantae_admin USING (true);
CREATE POLICY admin_loja        ON loja               TO vantae_admin USING (true);
CREATE POLICY admin_oferta      ON oferta             TO vantae_admin USING (true);
CREATE POLICY admin_oferta_loja ON oferta_loja        TO vantae_admin USING (true);
CREATE POLICY admin_imagem      ON imagem_da_oferta   TO vantae_admin USING (true);
CREATE POLICY admin_pedido_de_loja ON pedido_de_loja  FOR SELECT TO vantae_admin USING (true);
CREATE POLICY admin_login       ON login_da_empresa   TO vantae_admin USING (true);
CREATE POLICY admin_dominio     ON dominio_do_login   TO vantae_admin USING (true);
CREATE POLICY admin_auditoria   ON registro_auditoria TO vantae_admin USING (true);

GRANT SELECT ON marca, oferta, oferta_loja, relatorio_mensal, adesao_mensal TO vantae_app;
GRANT SELECT (id, nome, cnpj, situacao) ON empresa TO vantae_app;  -- sem o preço: o funcionário também lê esta linha
GRANT SELECT, INSERT, UPDATE ON divulgacao TO vantae_app;
-- Sem ler a chave. A folha só anota o envio.
GRANT SELECT (empresa_id, id, criada_em, recebida_em, novas, atualizadas, desligadas, com_erro), INSERT (empresa_id, chave),
      UPDATE (recebida_em, novas, atualizadas, desligadas, com_erro), DELETE ON ligacao_da_folha TO vantae_app;
-- Sem o nome e a data de mudança: o RH descobriria quem já usa a conta.
GRANT SELECT (id, email, papel, empresa_id) ON usuario TO vantae_app;
GRANT SELECT ON imagem_da_oferta TO vantae_app, vantae_admin;
GRANT SELECT (id, marca_id, nome, cidade) ON loja TO vantae_app;
GRANT UPDATE (emitidos) ON oferta TO vantae_app;
GRANT SELECT, INSERT, UPDATE ON colaborador, cupom TO vantae_app;
GRANT SELECT, UPDATE (novo_cupom_id) ON aviso_do_cupom TO vantae_app;  -- responder só por responder_cupom
GRANT SELECT, UPDATE (avisada_em) ON troca_de_email TO vantae_app;
GRANT SELECT, INSERT, DELETE ON favorito_oferta, favorito_marca TO vantae_app;
GRANT UPDATE (avisar_desde) ON favorito_marca TO vantae_app;
GRANT SELECT, INSERT (colaborador_id, empresa_id, nome, cidade), DELETE ON pedido_de_loja TO vantae_app;
GRANT SELECT, INSERT, DELETE ON aparelho_com_aviso TO vantae_app;
GRANT SELECT ON aviso_enviado TO vantae_app;
GRANT SELECT (id, titular_id, empresa_id, apelido, codigo, expira_em, familiar_id, criado_em) ON convite_familiar TO vantae_app;
GRANT INSERT ON registro_auditoria TO vantae_app, vantae_loja, vantae_parceiro;

GRANT SELECT ON marca TO vantae_parceiro;
GRANT SELECT (id, marca_id, nome, cidade), INSERT (marca_id, nome, cidade, codigo_hash), UPDATE (codigo_hash)
  ON loja TO vantae_parceiro;
-- A situação fica fora do INSERT: promoção nova sempre entra em análise.
GRANT SELECT,
      INSERT (marca_id, titulo, categoria, tipo, desconto_percent, desconto_centavos, leve, pague, beneficio, cashback_percent,
              inicio, fim, limite_total, limite_por_pessoa, descricao, nao_vale_para, preco_inicial_centavos, etiquetas,
              imagem_id, imagem_descricao, forma, codigo_promocional, publica, titulo_busca, descricao_busca, edicao_de),
      UPDATE (titulo, categoria, tipo, desconto_percent, desconto_centavos, leve, pague, beneficio, cashback_percent,
              fim, limite_total, limite_por_pessoa, descricao, nao_vale_para, preco_inicial_centavos, etiquetas,
              imagem_id, imagem_descricao, forma, codigo_promocional, publica, titulo_busca, descricao_busca,
              situacao, motivo_devolucao, envio),
      DELETE  -- só a edição pendente; ver conferir_mudanca_do_parceiro
  ON oferta TO vantae_parceiro;
GRANT SELECT, INSERT (oferta_id, loja_id, marca_id), DELETE ON oferta_loja TO vantae_parceiro;
GRANT SELECT, INSERT (marca_id, jpeg) ON imagem_da_oferta TO vantae_parceiro;
GRANT INSERT (marca_id, jpeg) ON imagem_da_oferta TO vantae_admin;  -- a equipe também edita a promoção

GRANT SELECT ON loja, oferta, oferta_loja TO vantae_loja;
GRANT SELECT (id, empresa_id, oferta_id, codigo, tipo, desconto_percent, desconto_centavos, leve, pague, beneficio, cashback_percent,
              situacao, gerado_em, expira_em, usado_em) ON cupom TO vantae_loja;
GRANT UPDATE (situacao, usado_em, loja_id, economia_centavos, cashback_centavos) ON cupom TO vantae_loja;

GRANT SELECT, INSERT, UPDATE ON empresa, marca, loja, oferta, oferta_loja TO vantae_admin;
-- Sem o nome: só a própria pessoa o vê.
GRANT SELECT (id, email, papel, empresa_id, marca_id, criado_em), INSERT, UPDATE ON usuario TO vantae_admin;
GRANT DELETE ON oferta, oferta_loja TO vantae_admin;  -- aplicar_edicao apaga o pedido já aplicado
GRANT DELETE ON usuario TO vantae_admin;
GRANT SELECT ON colaborador, cupom, registro_auditoria TO vantae_admin;
GRANT SELECT, INSERT, DELETE ON relatorio_mensal, adesao_mensal, mes_fechado TO vantae_admin;
GRANT INSERT ON registro_auditoria TO vantae_admin;
-- O segredo entra e não volta para a tela.
GRANT SELECT (empresa_id, emissor, cliente, obrigatorio), INSERT, UPDATE, DELETE ON login_da_empresa TO vantae_admin;
GRANT SELECT, INSERT, DELETE ON dominio_do_login TO vantae_admin;
-- Sem a pessoa nem a empresa: para vender, basta saber quantos pediram.
GRANT SELECT (nome, cidade, chave_nome, chave_cidade, criado_em) ON pedido_de_loja TO vantae_admin;

-- Regras que precisam de uma única transação. Rodam com as permissões de quem chama.

-- O cupom recusado que ainda dá direito a outro: a equipe já conferiu, e a pessoa não ganhou outro nesta promoção.
-- O código da marca é igual para todos, então não há o que repor.
CREATE FUNCTION cupom_a_repor(p_oferta uuid) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT a.cupom_id FROM aviso_do_cupom a JOIN cupom c ON c.id = a.cupom_id
   WHERE a.oferta_id = p_oferta AND a.colaborador_id = ctx_colaborador() AND a.conferido_em IS NOT NULL
     AND c.situacao IN ('gerado', 'vencido')
     AND EXISTS (SELECT 1 FROM oferta o WHERE o.id = p_oferta AND o.forma = 'cupom')
     AND NOT EXISTS (SELECT 1 FROM aviso_do_cupom n
                      WHERE n.oferta_id = p_oferta AND n.colaborador_id = ctx_colaborador() AND n.novo_cupom_id IS NOT NULL)
   ORDER BY a.avisado_em LIMIT 1
$$;

-- O funcionário por trás de cada pessoa: o próprio, ou quem convidou o familiar. Serve para contar grupos sem que a família
-- de uma pessoa pareça várias.
CREATE FUNCTION titular_de(p_colaborador uuid) RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT coalesce(titular_id, id) FROM colaborador WHERE id = p_colaborador $$;

-- Familiar removido e convidado de novo não vê os cupons de antes, mas eles contam no limite por pessoa.
-- Sem isso, remover e convidar daria usos sem fim.
CREATE FUNCTION usos_antes_do_convite(p_oferta uuid) RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT count(*) FROM cupom c JOIN colaborador p ON p.id = c.colaborador_id
   WHERE c.oferta_id = p_oferta AND p.id = ctx_colaborador() AND p.titular_id IS NOT NULL
     AND c.situacao = 'usado' AND c.gerado_em < p.convite_em
$$;
REVOKE EXECUTE ON FUNCTION usos_antes_do_convite(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION usos_antes_do_convite(uuid) TO vantae_app;

CREATE FUNCTION gerar_cupom(p_oferta uuid) RETURNS cupom LANGUAGE plpgsql AS $$
DECLARE
  o oferta; c cupom; quem uuid := ctx_colaborador(); v_a_repor uuid;
BEGIN
  -- Trava a oferta: pedidos simultâneos da mesma oferta passam um por vez.
  SELECT * INTO o FROM oferta WHERE id = p_oferta FOR UPDATE;
  IF NOT FOUND OR o.situacao <> 'publicada' OR o.suspensa_em IS NOT NULL OR now() NOT BETWEEN o.inicio AND o.fim THEN
    RAISE EXCEPTION 'oferta_indisponivel';
  END IF;
  -- Trava a pessoa: um desligamento simultâneo espera ou vence, nunca se perde.
  PERFORM 1 FROM colaborador WHERE id = quem AND situacao = 'ativo' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'colaborador_sem_acesso'; END IF;

  UPDATE cupom SET situacao = 'vencido'
   WHERE oferta_id = p_oferta AND colaborador_id = quem AND situacao = 'gerado' AND expira_em <= now();
  SELECT * INTO c FROM cupom
   WHERE oferta_id = p_oferta AND colaborador_id = quem AND situacao = 'gerado';
  IF FOUND THEN RETURN c; END IF;  -- clique repetido devolve o mesmo cupom

  IF (SELECT count(*) FROM cupom
       WHERE oferta_id = p_oferta AND colaborador_id = quem AND situacao = 'usado')
     + usos_antes_do_convite(p_oferta) >= o.limite_por_pessoa THEN
    RAISE EXCEPTION 'limite_por_pessoa';
  END IF;
  -- O cupom recusado já gastou uma unidade do total. O que entra no lugar dele não gasta outra.
  v_a_repor := cupom_a_repor(p_oferta);
  IF v_a_repor IS NULL THEN
    IF o.emitidos >= o.limite_total THEN RAISE EXCEPTION 'oferta_esgotada'; END IF;
    UPDATE oferta SET emitidos = emitidos + 1 WHERE id = p_oferta;
  END IF;
  INSERT INTO cupom (empresa_id, colaborador_id, oferta_id, codigo,
                     tipo, desconto_percent, desconto_centavos, leve, pague, beneficio, cashback_percent, expira_em)
  VALUES (ctx_empresa(), quem, p_oferta,
          upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
          o.tipo, o.desconto_percent, o.desconto_centavos, o.leve, o.pague, o.beneficio, o.cashback_percent,
          -- O código da marca é o mesmo para todos: a pessoa fica com ele enquanto a promoção durar.
          CASE o.forma WHEN 'codigo' THEN o.fim ELSE least(o.fim, now() + interval '24 hours') END)
  RETURNING * INTO c;
  UPDATE aviso_do_cupom SET novo_cupom_id = c.id WHERE cupom_id = v_a_repor;
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
  VALUES (c.empresa_id, ctx_ator(), 'cupom.gerado', c.id);
  RETURN c;
END $$;

-- Cupons que a pessoa ainda pode usar. Roda com o dono das tabelas porque o cupom continua valendo
-- depois que a promoção é pausada ou a marca sai, e aí as políticas de oferta e marca escondem o nome delas.
-- A pessoa e a empresa vêm sempre do contexto.
-- O cupom individual guarda as condições de quando foi gerado. O código da marca segue a promoção como ela está hoje.
CREATE FUNCTION meus_cupons()
RETURNS TABLE (id uuid, oferta_id uuid, forma forma_de_uso, codigo text, expira_em timestamptz, titulo text, marca text,
               tipo tipo_de_oferta, desconto int, desconto_centavos int, leve int, pague int, beneficio text, cashback int, lojas text[], suspensa boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT c.id, c.oferta_id, o.forma, coalesce(o.codigo_promocional, c.codigo), v.expira_em, o.titulo, m.nome,
         p.tipo, p.desconto_percent, p.desconto_centavos, p.leve, p.pague, p.beneficio, p.cashback_percent,
         ARRAY(SELECT l.nome || ', ' || l.cidade FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
                WHERE ol.oferta_id = o.id
                  AND (ol.removida_em IS NULL OR (o.forma = 'cupom' AND ol.removida_em > c.gerado_em))
                ORDER BY lower(l.cidade), lower(l.nome)),
         o.suspensa_em IS NOT NULL
    FROM cupom c JOIN oferta o ON o.id = c.oferta_id JOIN marca m ON m.id = o.marca_id
   CROSS JOIN LATERAL (SELECT CASE o.forma WHEN 'codigo' THEN o.fim ELSE c.expira_em END AS expira_em) v
   CROSS JOIN LATERAL (SELECT o.tipo, o.desconto_percent, o.desconto_centavos, o.leve, o.pague, o.beneficio, o.cashback_percent
                        WHERE o.forma = 'codigo'
                       UNION ALL
                       SELECT c.tipo, c.desconto_percent, c.desconto_centavos, c.leve, c.pague, c.beneficio, c.cashback_percent
                        WHERE o.forma = 'cupom') p
   WHERE ctx_papel() = 'colaborador' AND c.empresa_id = ctx_empresa() AND c.colaborador_id = ctx_colaborador()
     AND c.situacao = 'gerado' AND v.expira_em > now()
   ORDER BY v.expira_em, c.id
$$;
-- Histórico da pessoa. Pelo mesmo motivo de meus_cupons, roda com o dono das tabelas.
CREATE FUNCTION meus_usos()
RETURNS TABLE (id uuid, usado_em timestamptz, titulo text, marca text, loja text, economia_centavos int,
               cashback_centavos int, resgatado_em timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT c.id, c.usado_em, o.titulo, m.nome, l.nome || ', ' || l.cidade, c.economia_centavos, c.cashback_centavos, c.resgatado_em
    FROM cupom c JOIN oferta o ON o.id = c.oferta_id JOIN marca m ON m.id = o.marca_id JOIN loja l ON l.id = c.loja_id
   WHERE ctx_papel() = 'colaborador' AND c.empresa_id = ctx_empresa() AND c.colaborador_id = ctx_colaborador()
     AND c.situacao = 'usado'
     AND c.gerado_em >= (SELECT coalesce(p.convite_em, '-infinity') FROM colaborador p WHERE p.id = c.colaborador_id)
   ORDER BY c.usado_em DESC, c.id
$$;
REVOKE EXECUTE ON FUNCTION meus_cupons(), meus_usos() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION meus_cupons(), meus_usos() TO vantae_app;

-- Resgate simulado de todo o saldo de cashback da pessoa: nenhum dinheiro sai daqui. Devolve o total, ou 0 se não havia saldo.
-- Um só UPDATE condicional: no segundo toque, as linhas já não estão no saldo. A política de cupom limita à própria pessoa.
CREATE FUNCTION resgatar_cashback() RETURNS int LANGUAGE plpgsql AS $$
DECLARE v_total int;
BEGIN
  -- Trava a pessoa: um desligamento simultâneo espera ou vence, nunca se perde.
  PERFORM 1 FROM colaborador WHERE id = ctx_colaborador() AND situacao = 'ativo' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'colaborador_sem_acesso'; END IF;
  WITH resgatados AS (
    UPDATE cupom SET resgatado_em = now()
     WHERE colaborador_id = ctx_colaborador() AND cashback_centavos > 0 AND resgatado_em IS NULL
    RETURNING cashback_centavos
  )
  SELECT coalesce(sum(cashback_centavos), 0) INTO v_total FROM resgatados;
  IF v_total > 0 THEN
    INSERT INTO registro_auditoria (empresa_id, ator, acao) VALUES (ctx_empresa(), ctx_ator(), 'cashback.resgatado');
  END IF;
  RETURN v_total;
END $$;
REVOKE EXECUTE ON FUNCTION resgatar_cashback() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resgatar_cashback() TO vantae_app;

-- Garantia do cupom. As funções abaixo rodam com o dono das tabelas: a contagem junta pessoas de todas as empresas,
-- e nenhum papel pode ler o aviso de outra pessoa. A pessoa vem sempre do contexto.

-- Os cupons que a pessoa pode avaliar: os que valem agora e os que venceram há até 7 dias sem uso.
CREATE FUNCTION cupons_a_avaliar()
RETURNS TABLE (id uuid, titulo text, marca text, vencido boolean, funcionou boolean, conferida boolean, lojas jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT c.id, o.titulo, m.nome, v.expira_em <= now(), a.funcionou, a.conferido_em IS NOT NULL,
         (SELECT coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'nome', l.nome || ', ' || l.cidade)
                                    ORDER BY lower(l.cidade), lower(l.nome)), '[]')
            FROM oferta_loja ol JOIN loja l ON l.id = ol.loja_id
           WHERE ol.oferta_id = o.id AND (ol.removida_em IS NULL OR ol.removida_em > c.gerado_em))
    FROM cupom c JOIN oferta o ON o.id = c.oferta_id JOIN marca m ON m.id = o.marca_id
    LEFT JOIN aviso_do_cupom a ON a.cupom_id = c.id
   CROSS JOIN LATERAL (SELECT CASE o.forma WHEN 'codigo' THEN o.fim ELSE c.expira_em END AS expira_em) v
   WHERE ctx_papel() = 'colaborador' AND c.empresa_id = ctx_empresa() AND c.colaborador_id = ctx_colaborador()
     AND c.situacao IN ('gerado', 'vencido') AND v.expira_em > now() - interval '7 days'
     AND c.gerado_em >= (SELECT coalesce(p.convite_em, '-infinity') FROM colaborador p WHERE p.id = c.colaborador_id)
   ORDER BY v.expira_em DESC, c.id
$$;

-- Guarda a resposta e, na segunda recusa de pessoas diferentes em 7 dias, tira a promoção do ar.
-- Um funcionário e os familiares dele contam como uma pessoa: senão, uma só tiraria qualquer promoção do ar.
-- False se o cupom não é da pessoa, já foi usado, venceu há mais de 7 dias ou a recusa já foi conferida.
CREATE FUNCTION responder_cupom(p_cupom uuid, p_funcionou boolean, p_loja uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_oferta uuid; v_loja uuid; v_antes boolean;
BEGIN
  SELECT oferta_id INTO v_oferta FROM cupom WHERE id = p_cupom AND colaborador_id = ctx_colaborador();
  IF NOT FOUND THEN RETURN false; END IF;
  -- Trava a oferta: duas recusas simultâneas contam uma à outra.
  PERFORM 1 FROM oferta WHERE id = v_oferta FOR UPDATE;
  PERFORM 1 FROM cupons_a_avaliar() a WHERE a.id = p_cupom AND NOT a.conferida;
  IF NOT FOUND THEN RETURN false; END IF;
  IF NOT p_funcionou THEN
    SELECT loja_id INTO v_loja FROM oferta_loja WHERE oferta_id = v_oferta AND loja_id = p_loja;
  END IF;
  SELECT funcionou INTO v_antes FROM aviso_do_cupom WHERE cupom_id = p_cupom;
  INSERT INTO aviso_do_cupom (cupom_id, empresa_id, colaborador_id, oferta_id, funcionou, loja_id)
  VALUES (p_cupom, ctx_empresa(), ctx_colaborador(), v_oferta, p_funcionou, v_loja)
  ON CONFLICT (cupom_id) DO UPDATE SET funcionou = p_funcionou, loja_id = v_loja, avisado_em = now();
  IF p_funcionou THEN RETURN true; END IF;

  IF v_antes IS DISTINCT FROM false THEN
    INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
    VALUES (ctx_empresa(), ctx_ator(), 'cupom.recusado', p_cupom);
  END IF;
  -- Se a loja aceitou o cupom depois, a recusa deixa de contar.
  UPDATE oferta SET suspensa_em = now()
   WHERE id = v_oferta AND suspensa_em IS NULL AND 2 <= (
     SELECT count(DISTINCT titular_de(a.colaborador_id)) FROM aviso_do_cupom a JOIN cupom c ON c.id = a.cupom_id
      WHERE a.oferta_id = v_oferta AND NOT a.funcionou AND a.conferido_em IS NULL
        AND a.avisado_em > now() - interval '7 days' AND c.situacao <> 'usado');
  IF FOUND THEN
    INSERT INTO registro_auditoria (ator, acao, alvo_id) VALUES ('sistema', 'oferta.suspensa', v_oferta);
  END IF;
  RETURN true;
END $$;

-- As promoções em que a pessoa pode pegar outro cupom no lugar do recusado. Roda com as permissões de quem chama:
-- promoção fora do ar não aparece.
CREATE FUNCTION cupons_a_repor() RETURNS TABLE (oferta_id uuid, titulo text, marca text) LANGUAGE sql STABLE AS $$
  SELECT o.id, o.titulo, m.nome FROM oferta o JOIN marca m ON m.id = o.marca_id
   WHERE ctx_papel() = 'colaborador' AND o.situacao = 'publicada' AND now() BETWEEN o.inicio AND o.fim
     AND o.id IN (SELECT a.oferta_id FROM aviso_do_cupom a WHERE a.colaborador_id = ctx_colaborador() AND a.conferido_em IS NOT NULL)
     AND cupom_a_repor(o.id) IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM cupom c WHERE c.oferta_id = o.id AND c.colaborador_id = ctx_colaborador()
                        AND c.situacao = 'gerado' AND c.expira_em > now())
     AND o.limite_por_pessoa > (SELECT count(*) FROM cupom c WHERE c.oferta_id = o.id AND c.colaborador_id = ctx_colaborador()
                                   AND c.situacao = 'usado')
   ORDER BY o.titulo
$$;

-- Data do selo "Conferida em": a equipe conferiu, uma loja aceitou um cupom ou alguém disse que funcionou.
-- A tela não diz qual dos três, para a data não revelar o uso de uma pessoa.
CREATE FUNCTION ultima_conferencia(p_oferta uuid) RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT greatest(o.conferida_em,
         (SELECT max(c.usado_em) FROM cupom c
           WHERE c.oferta_id = o.id AND c.situacao = 'usado' AND c.gerado_em >= coalesce(o.alterada_em, '-infinity')),
         (SELECT max(a.avisado_em) FROM aviso_do_cupom a
           WHERE a.oferta_id = o.id AND a.funcionou AND a.avisado_em >= coalesce(o.alterada_em, '-infinity')))
    FROM oferta o WHERE o.id = p_oferta
$$;

-- O que a equipe precisa para ligar para a loja: quantas pessoas, onde e quando. Nunca quem.
CREATE FUNCTION recusas_abertas()
RETURNS TABLE (oferta_id uuid, titulo text, marca text, suspensa boolean, pessoas int, ultima timestamptz, lojas jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH aberta AS (
    SELECT a.* FROM aviso_do_cupom a JOIN cupom c ON c.id = a.cupom_id
     WHERE NOT a.funcionou AND a.conferido_em IS NULL AND c.situacao <> 'usado')
  SELECT o.id, o.titulo, m.nome, o.suspensa_em IS NOT NULL,
         (SELECT count(DISTINCT titular_de(a.colaborador_id))::int FROM aberta a WHERE a.oferta_id = o.id),
         (SELECT max(a.avisado_em) FROM aberta a WHERE a.oferta_id = o.id),
         (SELECT coalesce(jsonb_agg(jsonb_build_object('nome', p.nome, 'recusas', p.recusas) ORDER BY p.recusas DESC, p.nome), '[]')
            FROM (SELECT l.nome || ', ' || l.cidade AS nome, count(*)::int AS recusas
                    FROM aberta a JOIN loja l ON l.id = a.loja_id WHERE a.oferta_id = o.id GROUP BY l.id) p)
    FROM oferta o JOIN marca m ON m.id = o.marca_id
   WHERE ctx_papel() = 'admin' AND o.situacao IN ('publicada', 'pausada') AND o.fim > now()
     AND (o.suspensa_em IS NOT NULL OR o.id IN (SELECT a.oferta_id FROM aberta a))
   ORDER BY o.suspensa_em IS NULL, 6, o.titulo
$$;

-- A equipe conferiu com a loja: o selo ganha a data, a promoção volta ao ar e quem teve recusa pode pegar outro cupom.
CREATE FUNCTION conferir_oferta(p_oferta uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF ctx_papel() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'somente_admin' USING ERRCODE = '42501'; END IF;
  UPDATE oferta SET conferida_em = now(), suspensa_em = NULL
   WHERE id = p_oferta AND situacao IN ('publicada', 'pausada') AND fim > now();
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE aviso_do_cupom SET conferido_em = now() WHERE oferta_id = p_oferta AND NOT funcionou AND conferido_em IS NULL;
  INSERT INTO registro_auditoria (ator, acao, alvo_id) VALUES (ctx_ator(), 'oferta.conferida', p_oferta);
  RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION cupons_a_avaliar(), responder_cupom(uuid, boolean, uuid), ultima_conferencia(uuid),
  recusas_abertas(), conferir_oferta(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION cupons_a_avaliar(), responder_cupom(uuid, boolean, uuid), ultima_conferencia(uuid) TO vantae_app;
GRANT EXECUTE ON FUNCTION recusas_abertas(), conferir_oferta(uuid), ultima_conferencia(uuid) TO vantae_admin;

-- Perfil de quem está pedindo. Estas funções rodam com o dono das tabelas porque nenhum papel lê a tabela perfil
-- nem o nome de outra pessoa. Quem é a pessoa vem sempre do contexto.
CREATE FUNCTION ctx_usuario() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT id FROM usuario
   WHERE id = nullif(current_setting('app.usuario_id', true), '')::uuid AND papel::text = ctx_papel()
$$;
CREATE FUNCTION meu_perfil()
RETURNS TABLE (nome text, email text, organizacao text, cnpj text, telefone text, cep text, rua text, numero text,
               complemento text, bairro text, cidade text, uf text, cpf_cifrado bytea, foto bytea, conferido_em timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.nome, u.email, coalesce(e.nome, m.nome), CASE u.papel WHEN 'rh' THEN e.cnpj WHEN 'parceiro' THEN m.cnpj END, coalesce(p.telefone, ''), coalesce(p.cep, ''), coalesce(p.rua, ''),
         coalesce(p.numero, ''), coalesce(p.complemento, ''), coalesce(p.bairro, ''), coalesce(p.cidade, ''),
         coalesce(p.uf, ''), p.cpf_cifrado, p.foto, p.conferido_em
    FROM usuario u LEFT JOIN empresa e ON e.id = u.empresa_id LEFT JOIN marca m ON m.id = u.marca_id
    LEFT JOIN perfil p ON p.usuario_id = u.id
   WHERE u.id = ctx_usuario()
$$;
CREATE FUNCTION salvar_meu_perfil(p_nome text, p_telefone text, p_cep text, p_rua text, p_numero text,
                                  p_complemento text, p_bairro text, p_cidade text, p_uf text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  UPDATE usuario SET nome = p_nome, atualizado_em = now() WHERE id = ctx_usuario();
  INSERT INTO perfil (usuario_id, telefone, cep, rua, numero, complemento, bairro, cidade, uf)
  SELECT id, p_telefone, p_cep, p_rua, p_numero, p_complemento, p_bairro, p_cidade, p_uf FROM ctx_usuario() id WHERE id IS NOT NULL
  ON CONFLICT (usuario_id) DO UPDATE
     SET telefone = p_telefone, cep = p_cep, rua = p_rua, numero = p_numero, complemento = p_complemento,
         bairro = p_bairro, cidade = p_cidade, uf = p_uf
$$;
-- NULL apaga. Quem entra por uma empresa ou marca se identifica pelo CNPJ dela, não pelo próprio CPF.
CREATE FUNCTION guardar_meu_cpf(p_cifrado bytea) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  INSERT INTO perfil (usuario_id, cpf_cifrado) SELECT id, p_cifrado FROM ctx_usuario() id WHERE id IS NOT NULL AND ctx_papel() IN ('colaborador', 'admin')
  ON CONFLICT (usuario_id) DO UPDATE SET cpf_cifrado = p_cifrado
$$;
CREATE FUNCTION guardar_minha_foto(p_foto bytea) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  INSERT INTO perfil (usuario_id, foto) SELECT id, p_foto FROM ctx_usuario() id WHERE id IS NOT NULL
  ON CONFLICT (usuario_id) DO UPDATE SET foto = p_foto
$$;

-- Quando a pessoa muda algo, o RH confere de novo.
CREATE FUNCTION desfazer_conferencia() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.conferido_em := NULL;
  NEW.mudado_em := clock_timestamp();
  RETURN NEW;
END $$;
CREATE TRIGGER perfil_mudou BEFORE UPDATE ON perfil
  FOR EACH ROW WHEN (NEW.conferido_em IS NOT DISTINCT FROM OLD.conferido_em) EXECUTE FUNCTION desfazer_conferencia();

-- Os perfis que o RH pode ler: os da própria empresa, e só de quem aceitou a versão dos termos que avisa disso.
-- Perfil vazio não aparece, para ficar igual ao de quem não aceitou ou nunca entrou.
CREATE FUNCTION perfis_da_empresa(p_versao text)
RETURNS TABLE (colaborador_id uuid, usuario_id uuid, nome text, telefone text, cep text, rua text, numero text,
               complemento text, bairro text, cidade text, uf text, cpf_cifrado bytea, foto bytea,
               mudado_em timestamptz, conferido_em timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT c.id, u.id, u.nome, p.telefone, p.cep, p.rua, p.numero, p.complemento, p.bairro, p.cidade, p.uf,
         p.cpf_cifrado, p.foto, p.mudado_em, p.conferido_em
    FROM colaborador c JOIN usuario u ON u.id = c.usuario_id JOIN perfil p ON p.usuario_id = u.id
   WHERE ctx_papel() = 'rh' AND c.empresa_id = ctx_empresa() AND c.titular_id IS NULL AND c.situacao = 'ativo' AND c.termos_versao = p_versao
     AND (concat(u.nome, p.telefone, p.cep, p.rua, p.numero, p.complemento, p.bairro, p.cidade, p.uf) <> ''
          OR p.cpf_cifrado IS NOT NULL OR p.foto IS NOT NULL)
$$;
-- p_lido é o mudado_em que o RH tinha na tela: se a pessoa mudou algo depois, a conferência não vale.
CREATE FUNCTION conferir_perfil(p_colaborador text, p_versao text, p_lido text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_colaborador uuid;
BEGIN
  UPDATE perfil p SET conferido_em = now()
    FROM perfis_da_empresa(p_versao) v
   WHERE v.usuario_id = p.usuario_id AND v.colaborador_id::text = p_colaborador
     AND p.conferido_em IS NULL AND p.mudado_em::text = p_lido
  RETURNING v.colaborador_id INTO v_colaborador;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
  VALUES (ctx_empresa(), ctx_ator(), 'colaborador.perfil_conferido', v_colaborador);
  RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION perfis_da_empresa(text), conferir_perfil(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION perfis_da_empresa(text), conferir_perfil(text, text, text) TO vantae_app;

-- A pessoa troca o próprio e-mail: precisa do código enviado ao atual e do enviado ao novo.
CREATE FUNCTION pedir_minha_troca(p_email text, p_codigos bytea) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  INSERT INTO troca_do_proprio_email (usuario_id, email_novo, codigos, expira_em)
  SELECT id, p_email, p_codigos, now() + interval '10 minutes' FROM ctx_usuario() id WHERE id IS NOT NULL
  ON CONFLICT (usuario_id) DO UPDATE
     SET email_novo = p_email, codigos = p_codigos, expira_em = now() + interval '10 minutes', erros = 0
$$;
CREATE FUNCTION confirmar_minha_troca(p_email text, p_codigos bytea) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_usuario uuid := ctx_usuario(); v_colaborador uuid; v_confere boolean;
BEGIN
  -- Trava a pessoa antes do pedido: um desligamento simultâneo espera ou vence.
  SELECT id INTO v_colaborador FROM colaborador WHERE usuario_id = v_usuario AND situacao <> 'desligado' FOR UPDATE;
  IF NOT FOUND AND ctx_papel() = 'colaborador' THEN RETURN 'codigo_invalido'; END IF;
  -- Conta o palpite antes de responder. Depois de 5, só um pedido novo.
  UPDATE troca_do_proprio_email SET erros = erros + 1
   WHERE usuario_id = v_usuario AND email_novo = p_email AND expira_em > now() AND erros < 5
  RETURNING codigos = p_codigos INTO v_confere;
  IF v_confere IS NOT TRUE THEN RETURN 'codigo_invalido'; END IF;
  DELETE FROM troca_do_proprio_email WHERE usuario_id = v_usuario;
  BEGIN
    UPDATE usuario SET email = p_email, atualizado_em = now() WHERE id = v_usuario;
  EXCEPTION WHEN unique_violation THEN
    RETURN 'email_em_uso';
  END;
  UPDATE colaborador SET email = p_email WHERE id = v_colaborador;
  DELETE FROM troca_de_email WHERE colaborador_id = v_colaborador;
  DELETE FROM sessao WHERE usuario_id = v_usuario;
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
  SELECT empresa_id, ctx_ator(), CASE WHEN v_colaborador IS NULL THEN 'usuario.email_trocado' ELSE 'colaborador.email_trocado' END,
         coalesce(v_colaborador, v_usuario)
    FROM usuario WHERE id = v_usuario;
  RETURN 'trocado';
END $$;
REVOKE EXECUTE ON FUNCTION ctx_usuario(), meu_perfil(), guardar_meu_cpf(bytea), guardar_minha_foto(bytea),
  salvar_meu_perfil(text, text, text, text, text, text, text, text, text),
  pedir_minha_troca(text, bytea), confirmar_minha_troca(text, bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION meu_perfil(), guardar_meu_cpf(bytea), guardar_minha_foto(bytea),
  salvar_meu_perfil(text, text, text, text, text, text, text, text, text),
  pedir_minha_troca(text, bytea), confirmar_minha_troca(text, bytea) TO vantae_app, vantae_admin, vantae_parceiro;

-- Quanto a pessoa deixou de pagar. NULL nos tipos sem valor em reais.
CREATE FUNCTION economia_do_cupom(p_tipo tipo_de_oferta, p_percent int, p_centavos int, p_compra int) RETURNS int
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p_tipo WHEN 'percentual' THEN (p_compra::bigint * p_percent / 100)::int
                     WHEN 'valor' THEN least(p_centavos, p_compra) END
$$;

-- A aplicação confere antes o código do atendente e limita as tentativas.
-- O valor da compra só é obrigatório quando a vantagem depende dele. Devolve a economia.
CREATE FUNCTION usar_cupom(p_codigo text, p_loja uuid, p_compra_centavos int)
RETURNS int LANGUAGE plpgsql AS $$
DECLARE
  v_id uuid; v_empresa uuid; v_economia int; v_motivo text;
BEGIN
  IF p_compra_centavos <= 0 THEN RAISE EXCEPTION 'valor_invalido'; END IF;
  -- Um só UPDATE condicional: quem chegar em segundo não encontra a linha.
  UPDATE cupom c
     SET situacao = 'usado', usado_em = now(), loja_id = p_loja,
         economia_centavos = economia_do_cupom(c.tipo, c.desconto_percent, c.desconto_centavos, p_compra_centavos),
         cashback_centavos = p_compra_centavos::bigint * c.cashback_percent / 100
    FROM oferta o
   WHERE c.codigo = p_codigo AND o.id = c.oferta_id AND o.forma = 'cupom'
     AND c.situacao = 'gerado' AND c.expira_em > now()
     AND (p_compra_centavos IS NOT NULL OR c.tipo NOT IN ('percentual', 'valor', 'cashback'))
     AND EXISTS (SELECT 1 FROM oferta_loja ol WHERE ol.oferta_id = o.id AND ol.loja_id = p_loja
                   AND (ol.removida_em IS NULL OR ol.removida_em > c.gerado_em))
  RETURNING c.id, c.empresa_id, economia_do_cupom(c.tipo, c.desconto_percent, c.desconto_centavos, p_compra_centavos)
       INTO v_id, v_empresa, v_economia;
  IF NOT FOUND THEN
    -- Só explica a recusa; a decisão já foi tomada no UPDATE acima.
    SELECT CASE
             WHEN situacao <> 'gerado' THEN 'cupom_' || situacao
             WHEN expira_em <= now()   THEN 'cupom_vencido'
             WHEN p_compra_centavos IS NULL AND tipo IN ('percentual', 'valor', 'cashback') THEN 'valor_invalido'
             ELSE 'loja_nao_participa'
           END INTO v_motivo FROM cupom WHERE codigo = p_codigo;
    RAISE EXCEPTION '%', coalesce(v_motivo, 'cupom_inexistente');
  END IF;
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
  VALUES (v_empresa, 'loja:' || p_loja, 'cupom.usado', v_id);
  RETURN v_economia;
END $$;

-- Fecha um mês de todas as empresas, no horário de São Paulo. Devolve false se ele já estava fechado.
-- Categoria com menos de 10 pessoas entra em 'demais'. Se 'demais' não chega a 10, recebe também a menor
-- categoria visível, até chegar. Descartar as pequenas esconderia parte da economia do total.
-- Familiar não entra na adesão nem no custo. O uso dele soma na economia, e ele e o funcionário contam como uma pessoa.
CREATE FUNCTION fechar_mes(p_mes date) RETURNS boolean
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
  v_inicio timestamptz := p_mes::timestamp AT TIME ZONE 'America/Sao_Paulo';
  v_fim timestamptz := (p_mes + interval '1 month') AT TIME ZONE 'America/Sao_Paulo';
  v_empresa uuid; v_demais text[]; v_proxima text;
BEGIN
  IF v_fim > now() THEN RAISE EXCEPTION 'mes_aberto'; END IF;
  INSERT INTO mes_fechado (mes) VALUES (p_mes) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;

  INSERT INTO adesao_mensal (empresa_id, mes, elegiveis, custo_centavos, ativos)
  SELECT empresa_id, p_mes, count(*), count(*) * (SELECT e.preco_centavos FROM empresa e WHERE e.id = colaborador.empresa_id),
         -- Um grupo pequeno também se deduz por subtração: "118 de 120" mostra que faltam 2.
         CASE WHEN count(*) FILTER (WHERE situacao = 'ativo') BETWEEN 10 AND count(*) - 10
              THEN count(*) FILTER (WHERE situacao = 'ativo') END
    FROM colaborador WHERE situacao <> 'desligado' AND titular_id IS NULL GROUP BY empresa_id HAVING count(*) >= 10;

  FOR v_empresa IN SELECT DISTINCT empresa_id FROM cupom WHERE usado_em >= v_inicio AND usado_em < v_fim LOOP
    SELECT coalesce(array_agg(categoria), '{}') INTO v_demais FROM (
      SELECT o.categoria FROM cupom c JOIN oferta o ON o.id = c.oferta_id
       WHERE c.empresa_id = v_empresa AND c.usado_em >= v_inicio AND c.usado_em < v_fim
       GROUP BY 1 HAVING count(DISTINCT titular_de(c.colaborador_id)) < 10) pequenas;

    WHILE cardinality(v_demais) > 0 AND 10 > (
      SELECT count(DISTINCT titular_de(c.colaborador_id)) FROM cupom c JOIN oferta o ON o.id = c.oferta_id
       WHERE c.empresa_id = v_empresa AND c.usado_em >= v_inicio AND c.usado_em < v_fim AND o.categoria = ANY (v_demais))
    LOOP
      SELECT o.categoria INTO v_proxima FROM cupom c JOIN oferta o ON o.id = c.oferta_id
       WHERE c.empresa_id = v_empresa AND c.usado_em >= v_inicio AND c.usado_em < v_fim AND o.categoria <> ALL (v_demais)
       GROUP BY 1 ORDER BY count(DISTINCT titular_de(c.colaborador_id)), 1 LIMIT 1;
      EXIT WHEN NOT FOUND;  -- menos de 10 pessoas na empresa inteira: o HAVING abaixo não grava nada
      v_demais := v_demais || v_proxima;
    END LOOP;

    INSERT INTO relatorio_mensal (empresa_id, mes, categoria, pessoas, cupons_usados, economia_centavos)
    SELECT v_empresa, p_mes, CASE WHEN o.categoria = ANY (v_demais) THEN 'demais' ELSE o.categoria END,
           count(DISTINCT titular_de(c.colaborador_id)), count(*), coalesce(sum(c.economia_centavos), 0)
      FROM cupom c JOIN oferta o ON o.id = c.oferta_id
     WHERE c.empresa_id = v_empresa AND c.usado_em >= v_inicio AND c.usado_em < v_fim
     GROUP BY 3 HAVING count(DISTINCT titular_de(c.colaborador_id)) >= 10;
  END LOOP;
  RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION fechar_mes(date) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fechar_mes(date) TO vantae_admin;

-- Desligar bloqueia a pessoa, cancela os cupons em aberto e apaga as sessões na mesma transação.
-- O RH não enxerga cupom nem sessão, então isso roda num gatilho com o dono das tabelas.
CREATE FUNCTION encerrar_acesso_do_desligado() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  UPDATE cupom SET situacao = 'cancelado' WHERE colaborador_id = NEW.id AND situacao = 'gerado';
  DELETE FROM sessao WHERE usuario_id = NEW.usuario_id;
  DELETE FROM troca_de_email WHERE colaborador_id = NEW.id;
  DELETE FROM entrada_por_convite WHERE colaborador_id = NEW.id;
  DELETE FROM favorito_oferta WHERE colaborador_id = NEW.id;
  DELETE FROM favorito_marca WHERE colaborador_id = NEW.id;
  DELETE FROM pedido_de_loja WHERE colaborador_id = NEW.id;
  DELETE FROM aparelho_com_aviso WHERE colaborador_id = NEW.id;
  DELETE FROM aviso_enviado WHERE colaborador_id = NEW.id;
  DELETE FROM troca_do_proprio_email WHERE usuario_id = NEW.usuario_id;
  DELETE FROM perfil WHERE usuario_id = NEW.usuario_id;
  UPDATE usuario SET nome = '' WHERE id = NEW.usuario_id;
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
  VALUES (NEW.empresa_id, ctx_ator(), CASE WHEN NEW.titular_id IS NULL THEN 'colaborador.desligado' ELSE 'familiar.removido' END, NEW.id);
  -- Os familiares saem junto com o funcionário: cada um passa por este mesmo gatilho.
  UPDATE colaborador SET situacao = 'desligado' WHERE titular_id = NEW.id AND situacao <> 'desligado';
  DELETE FROM convite_familiar WHERE titular_id = NEW.id OR familiar_id = NEW.id;
  -- Do familiar não sobra e-mail nem acesso. Ficam os cupons usados e o código do CPF, para o limite por pessoa.
  IF NEW.titular_id IS NOT NULL THEN
    UPDATE colaborador SET usuario_id = NULL, email = NULL WHERE id = NEW.id;
    DELETE FROM usuario WHERE id = NEW.usuario_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER colaborador_desligado AFTER UPDATE OF situacao ON colaborador
  FOR EACH ROW WHEN (NEW.situacao = 'desligado' AND OLD.situacao <> 'desligado')
  EXECUTE FUNCTION encerrar_acesso_do_desligado();

-- Quem volta à empresa: o RH reativa, e a pessoa aceita os termos de novo ao entrar.
CREATE FUNCTION registrar_reativacao() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
  VALUES (NEW.empresa_id, ctx_ator(), 'colaborador.reativado', NEW.id);
  RETURN NEW;
END $$;
CREATE TRIGGER colaborador_reativado AFTER UPDATE OF situacao ON colaborador
  FOR EACH ROW WHEN (OLD.situacao = 'desligado' AND NEW.situacao <> 'desligado' AND NEW.titular_id IS NULL)
  EXECUTE FUNCTION registrar_reativacao();

-- O Parceiro não aprova a própria promoção. A que já foi aprovada ele só pausa e retoma: para mudar o resto,
-- grava uma edição, que é outra linha. O que está em análise muda com um novo envio, para a equipe não aprovar sem ler.
CREATE FUNCTION conferir_mudanca_do_parceiro() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.edicao_de IS NOT NULL THEN RETURN OLD; END IF;
  ELSIF OLD.situacao IN ('em_analise', 'devolvida') THEN
    IF NEW.situacao = 'em_analise' AND NEW.envio = OLD.envio + 1 THEN RETURN NEW; END IF;
  ELSIF (OLD.situacao, NEW.situacao) IN (('publicada', 'pausada'), ('pausada', 'publicada'))
        AND to_jsonb(NEW) - 'situacao' = to_jsonb(OLD) - 'situacao' THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'mudanca_nao_permitida' USING ERRCODE = '42501';
END $$;
CREATE TRIGGER oferta_do_parceiro BEFORE UPDATE OR DELETE ON oferta
  FOR EACH ROW WHEN (current_user = 'vantae_parceiro') EXECUTE FUNCTION conferir_mudanca_do_parceiro();

-- Os avisos dependem desta data, então ela não fica por conta de quem publica.
CREATE FUNCTION marcar_publicacao() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.publicada_em := coalesce(NEW.publicada_em, now());
  RETURN NEW;
END $$;
CREATE TRIGGER oferta_publicada BEFORE INSERT OR UPDATE OF situacao ON oferta
  FOR EACH ROW WHEN (NEW.situacao = 'publicada') EXECUTE FUNCTION marcar_publicacao();

-- Escolhe quem recebe aviso no celular agora e já conta o envio no limite de dois por pessoa em sete dias.
-- Roda com o dono das tabelas: a equipe dispara os avisos, mas recebe só os endereços, sem saber de quem são nem do que a pessoa gosta.
-- O que passar do limite continua como novidade no site e entra no próximo aviso.
CREATE FUNCTION separar_avisos() RETURNS SETOF text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('separar_avisos'));  -- duas aprovações juntas não avisam a mesma pessoa duas vezes
  RETURN QUERY
  WITH quem AS (
    SELECT DISTINCT a.colaborador_id, a.empresa_id
      FROM aparelho_com_aviso a
      JOIN colaborador c ON c.id = a.colaborador_id AND c.situacao = 'ativo'
      JOIN empresa e ON e.id = c.empresa_id AND e.situacao = 'ativa'
      JOIN favorito_marca f ON f.colaborador_id = a.colaborador_id AND f.avisar_desde IS NOT NULL
      JOIN marca m ON m.id = f.marca_id AND m.situacao = 'ativa'
      JOIN oferta o ON o.marca_id = m.id
      LEFT JOIN aviso_enviado v ON v.colaborador_id = a.colaborador_id
     WHERE o.situacao = 'publicada' AND o.suspensa_em IS NULL AND now() BETWEEN o.inicio AND o.fim AND o.emitidos < o.limite_total
       AND greatest(o.inicio, o.publicada_em) > greatest(f.avisar_desde, a.ligado_em, v.ultimo)
       AND (v.penultimo IS NULL OR v.penultimo <= now() - interval '7 days')
  ), conta AS (
    INSERT INTO aviso_enviado AS v (colaborador_id, empresa_id, ultimo) SELECT colaborador_id, empresa_id, now() FROM quem
    ON CONFLICT (colaborador_id) DO UPDATE SET penultimo = v.ultimo, ultimo = now()
  )
  SELECT a.endereco FROM aparelho_com_aviso a JOIN quem USING (colaborador_id);
END $$;
-- O serviço de avisos disse que estes endereços não existem mais.
CREATE FUNCTION esquecer_aparelhos(p_enderecos text[]) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$ DELETE FROM aparelho_com_aviso WHERE endereco = ANY (p_enderecos) $$;
REVOKE EXECUTE ON FUNCTION separar_avisos(), esquecer_aparelhos(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION separar_avisos(), esquecer_aparelhos(text[]) TO vantae_admin;

-- As lojas também fazem parte do que a equipe aprovou.
CREATE FUNCTION conferir_lojas_do_parceiro() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM oferta WHERE id = coalesce(NEW.oferta_id, OLD.oferta_id) AND situacao NOT IN ('em_analise', 'devolvida')) THEN
    RAISE EXCEPTION 'mudanca_nao_permitida' USING ERRCODE = '42501';
  END IF;
  RETURN coalesce(NEW, OLD);
END $$;
CREATE TRIGGER lojas_do_parceiro BEFORE INSERT OR DELETE ON oferta_loja
  FOR EACH ROW WHEN (current_user = 'vantae_parceiro') EXECUTE FUNCTION conferir_lojas_do_parceiro();

-- Toda mudança de situação da oferta fica registrada, por qualquer caminho que altere a tabela.
CREATE FUNCTION auditar_oferta() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO registro_auditoria (ator, acao, alvo_id)
  VALUES (ctx_ator(), 'oferta.' || NEW.situacao, coalesce(NEW.edicao_de, NEW.id));
  RETURN NEW;
END $$;
CREATE TRIGGER oferta_criada AFTER INSERT ON oferta
  FOR EACH ROW EXECUTE FUNCTION auditar_oferta();
CREATE TRIGGER oferta_mudou AFTER UPDATE OF situacao ON oferta
  FOR EACH ROW WHEN (NEW.situacao <> OLD.situacao) EXECUTE FUNCTION auditar_oferta();

-- A equipe aprovou uma edição: a promoção do ar recebe os dados e mantém o id, a contagem de cupons e a situação.
-- Cupom já gerado continua com o desconto e as lojas de antes. False se a edição mudou, venceu ou já foi decidida.
CREATE FUNCTION aplicar_edicao(p_edicao uuid, p_envio int) RETURNS boolean
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE v_oferta uuid; e oferta;
BEGIN
  -- Trava primeiro a promoção do ar, na mesma ordem de quem edita, para um não esperar pelo outro sem fim.
  SELECT edicao_de INTO v_oferta FROM oferta WHERE id = p_edicao;
  PERFORM 1 FROM oferta WHERE id = v_oferta AND situacao IN ('publicada', 'pausada') FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  SELECT * INTO e FROM oferta
   WHERE id = p_edicao AND envio = p_envio AND situacao = 'em_analise' AND fim > now() FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  -- O selo "Conferida em" recomeça: o que foi conferido eram as condições antigas.
  -- A forma de uso não muda: quem já pegou um cupom ficaria sem saber como usar.
  UPDATE oferta SET titulo = e.titulo, categoria = e.categoria, fim = e.fim,
         tipo = e.tipo, desconto_percent = e.desconto_percent, desconto_centavos = e.desconto_centavos,
         leve = e.leve, pague = e.pague, beneficio = e.beneficio, cashback_percent = e.cashback_percent,
         limite_total = greatest(e.limite_total, emitidos), limite_por_pessoa = e.limite_por_pessoa,
         descricao = e.descricao, nao_vale_para = e.nao_vale_para, preco_inicial_centavos = e.preco_inicial_centavos, alterada_em = now(), conferida_em = NULL, etiquetas = e.etiquetas, imagem_id = e.imagem_id, imagem_descricao = e.imagem_descricao,
         codigo_promocional = e.codigo_promocional, publica = e.publica, titulo_busca = e.titulo_busca,
         descricao_busca = e.descricao_busca
   WHERE id = v_oferta;
  UPDATE oferta_loja SET removida_em = now()
   WHERE oferta_id = v_oferta AND removida_em IS NULL
     AND loja_id NOT IN (SELECT loja_id FROM oferta_loja WHERE oferta_id = p_edicao);
  INSERT INTO oferta_loja (oferta_id, loja_id, marca_id)
  SELECT v_oferta, loja_id, marca_id FROM oferta_loja WHERE oferta_id = p_edicao
  ON CONFLICT (oferta_id, loja_id) DO UPDATE SET removida_em = NULL;
  DELETE FROM oferta_loja WHERE oferta_id = p_edicao;
  DELETE FROM oferta WHERE id = p_edicao;
  INSERT INTO registro_auditoria (ator, acao, alvo_id) VALUES (ctx_ator(), 'oferta.alterada', v_oferta);
  RETURN true;
END $$;
REVOKE EXECUTE ON FUNCTION aplicar_edicao(uuid, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION aplicar_edicao(uuid, int) TO vantae_admin;

-- Imagem que nenhuma promoção usa mais é apagada. Roda com o dono das tabelas porque nenhum papel apaga imagem.
CREATE FUNCTION apagar_imagem_sem_uso() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  DELETE FROM imagem_da_oferta WHERE id = OLD.imagem_id AND NOT EXISTS (SELECT 1 FROM oferta WHERE imagem_id = OLD.imagem_id);
  RETURN NULL;
END $$;
CREATE TRIGGER oferta_sem_imagem AFTER UPDATE OF imagem_id OR DELETE ON oferta
  FOR EACH ROW WHEN (OLD.imagem_id IS NOT NULL) EXECUTE FUNCTION apagar_imagem_sem_uso();

-- Entrada por código: 5 tentativas erradas bloqueiam por 15 minutos, mesmo pedindo outro código.
CREATE TABLE tentativa_entrada (
  chave          bytea PRIMARY KEY CHECK (octet_length(chave) = 32),  -- HMAC do e-mail digitado ou da loja; nunca o valor
  erros          int NOT NULL,
  ultima_em      timestamptz NOT NULL,
  bloqueado_ate  timestamptz
);

-- Conta a tentativa antes de conferir o código, para que palpites simultâneos não passem do limite.
-- Quem acerta chama limpar_tentativas. Depois de 15 minutos sem errar, a contagem recomeça.
CREATE FUNCTION reservar_tentativa(p_chave bytea, p_limite int DEFAULT 5) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  INSERT INTO tentativa_entrada AS t (chave, erros, ultima_em) VALUES (p_chave, 1, now())
  ON CONFLICT (chave) DO UPDATE
     SET erros = CASE WHEN t.ultima_em <= now() - interval '15 minutes' THEN 1 ELSE t.erros + 1 END,
         bloqueado_ate = CASE WHEN t.ultima_em > now() - interval '15 minutes' AND t.erros + 1 >= p_limite
                              THEN now() + interval '15 minutes' END,
         ultima_em = now()
   WHERE t.bloqueado_ate IS NULL OR t.bloqueado_ate <= now();
  RETURN FOUND;  -- bloqueado: o WHERE não deixa atualizar
END $$;

CREATE FUNCTION limpar_tentativas(p_chave bytea) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS
  $$ DELETE FROM tentativa_entrada WHERE chave = p_chave $$;

-- Para o caixa, que só conta depois do erro: vários caixas da mesma loja validam ao mesmo tempo.
CREATE FUNCTION tentativa_bloqueada(p_chave bytea) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
  $$ SELECT EXISTS (SELECT 1 FROM tentativa_entrada WHERE chave = p_chave AND bloqueado_ate > now()) $$;

REVOKE EXECUTE ON FUNCTION reservar_tentativa(bytea, int), limpar_tentativas(bytea), tentativa_bloqueada(bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION reservar_tentativa(bytea, int), limpar_tentativas(bytea) TO vantae_entrada, vantae_loja;
GRANT EXECUTE ON FUNCTION tentativa_bloqueada(bytea) TO vantae_entrada, vantae_loja;

-- Tabelas da biblioteca de entrada (Better Auth). Só o papel da entrada as acessa.
CREATE TABLE sessao (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id     uuid NOT NULL REFERENCES usuario ON DELETE CASCADE,
  token          text NOT NULL UNIQUE,
  expira_em      timestamptz NOT NULL,
  ip             text,  -- fica vazio: não é coletado
  navegador      text,  -- fica vazio: não é coletado
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessao_usuario ON sessao (usuario_id);

CREATE TABLE verificacao (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identificador  text NOT NULL,  -- resumo do e-mail
  valor          text NOT NULL,  -- HMAC do código e número de erros
  expira_em      timestamptz NOT NULL,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  atualizado_em  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX verificacao_identificador ON verificacao (identificador);

-- Contas de login externo. A biblioteca consulta ao sair; fica vazia, porque só há entrada por código.
CREATE TABLE conta (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  uuid NOT NULL REFERENCES usuario ON DELETE CASCADE
);

CREATE POLICY entrada_usuario ON usuario FOR SELECT TO vantae_entrada USING (true);
GRANT SELECT ON usuario, conta TO vantae_entrada;
GRANT SELECT, INSERT, UPDATE, DELETE ON sessao, verificacao TO vantae_entrada;

-- Autorização do assistente de IA (OAuth 2.1). Nomes e colunas são os da biblioteca, por isso em inglês.
-- Só o papel da entrada as acessa. Listas ficam em jsonb.
CREATE TABLE jwks (  -- chaves que assinam os acessos; a privada é gravada cifrada com o ENTRADA_SEGREDO
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "publicKey"   text NOT NULL,
  "privateKey"  text NOT NULL,
  "createdAt"   timestamptz NOT NULL,
  "expiresAt"   timestamptz,
  alg           text,
  crv           text
);
CREATE TABLE "oauthResource" (  -- o endereço do MCP, gravado quando a aplicação liga
  id                              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier                      text NOT NULL UNIQUE,
  name                            text NOT NULL,
  "accessTokenTtl"                int,
  "refreshTokenTtl"               int,
  "signingAlgorithm"              text,
  "signingKeyId"                  text,
  "allowedScopes"                 jsonb,
  "customClaims"                  jsonb,
  "dpopBoundAccessTokensRequired" boolean,
  disabled                        boolean,
  "createdAt"                     timestamptz,
  "updatedAt"                     timestamptz,
  "policyVersion"                 int,
  metadata                        jsonb
);
CREATE TABLE "oauthClient" (  -- os assistentes, identificados pelo endereço que publicam
  id                                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "clientId"                         text NOT NULL UNIQUE,
  "clientSecret"                     text,
  "clientDiscoveryId"                text,
  disabled                           boolean,
  "skipConsent"                      boolean,
  "enableEndSession"                 boolean,
  "subjectType"                      text,
  scopes                             jsonb,
  "clientCredentialsScopes"          jsonb,
  "userId"                           uuid REFERENCES usuario ON DELETE CASCADE,
  "createdAt"                        timestamptz,
  "updatedAt"                        timestamptz,
  name                               text,
  uri                                text,
  icon                               text,
  contacts                           jsonb,
  tos                                text,
  policy                             text,
  "softwareId"                       text,
  "softwareVersion"                  text,
  "softwareStatement"                text,
  "redirectUris"                     jsonb NOT NULL,
  "postLogoutRedirectUris"           jsonb,
  "backchannelLogoutUri"             text,
  "backchannelLogoutSessionRequired" boolean,
  "tokenEndpointAuthMethod"          text,
  "applicationType"                  text,
  jwks                               text,
  "jwksUri"                          text,
  "grantTypes"                       jsonb,
  "responseTypes"                    jsonb,
  "requirePKCE"                      boolean,
  "dpopBoundAccessTokens"            boolean,
  "referenceId"                      text,
  metadata                           jsonb
);
CREATE TABLE "oauthClientResource" (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "clientId"    text NOT NULL REFERENCES "oauthClient" ("clientId") ON DELETE CASCADE,
  "resourceId"  text NOT NULL REFERENCES "oauthResource" (identifier) ON DELETE CASCADE,
  metadata      jsonb,
  "createdAt"   timestamptz
);
CREATE INDEX ON "oauthClientResource" ("clientId");
CREATE TABLE "oauthRefreshToken" (  -- fica vazia: o acesso vence em 1 hora e não se renova sozinho
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token                      text NOT NULL UNIQUE,
  "clientId"                 text NOT NULL REFERENCES "oauthClient" ("clientId") ON DELETE CASCADE,
  "sessionId"                uuid REFERENCES sessao ON DELETE SET NULL,
  "userId"                   uuid NOT NULL REFERENCES usuario ON DELETE CASCADE,
  "referenceId"              text,
  "authorizationCodeId"      text,
  resources                  jsonb,
  "requestedUserInfoClaims"  jsonb,
  "expiresAt"                timestamptz NOT NULL,
  "createdAt"                timestamptz NOT NULL,
  revoked                    timestamptz,
  "rotatedAt"                timestamptz,
  "rotationReplayResponse"   text,
  "rotationReplayExpiresAt"  timestamptz,
  "authTime"                 timestamptz,
  confirmation               jsonb,
  scopes                     jsonb NOT NULL
);
CREATE TABLE "oauthAccessToken" (
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token                      text NOT NULL UNIQUE,
  "clientId"                 text NOT NULL REFERENCES "oauthClient" ("clientId") ON DELETE CASCADE,
  "sessionId"                uuid REFERENCES sessao ON DELETE SET NULL,
  "userId"                   uuid REFERENCES usuario ON DELETE CASCADE,
  "referenceId"              text,
  "authorizationCodeId"      text,
  resources                  jsonb,
  "requestedUserInfoClaims"  jsonb,
  "refreshId"                uuid REFERENCES "oauthRefreshToken" ON DELETE CASCADE,
  "expiresAt"                timestamptz NOT NULL,
  "createdAt"                timestamptz NOT NULL,
  revoked                    timestamptz,
  confirmation               jsonb,
  scopes                     jsonb NOT NULL
);
CREATE TABLE "oauthConsent" (  -- o que cada pessoa autorizou
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "clientId"                 text NOT NULL REFERENCES "oauthClient" ("clientId") ON DELETE CASCADE,
  "userId"                   uuid REFERENCES usuario ON DELETE CASCADE,
  "referenceId"              text,
  resources                  jsonb,
  "requestedUserInfoClaims"  jsonb,
  scopes                     jsonb NOT NULL,
  "createdAt"                timestamptz NOT NULL,
  "updatedAt"                timestamptz NOT NULL
);
CREATE INDEX ON "oauthConsent" ("userId", "clientId");
CREATE TABLE "oauthClientAssertion" (
  id           text PRIMARY KEY,
  "expiresAt"  timestamptz NOT NULL
);
GRANT SELECT, INSERT, UPDATE, DELETE ON jwks, "oauthResource", "oauthClient", "oauthClientResource", "oauthRefreshToken",
  "oauthAccessToken", "oauthConsent", "oauthClientAssertion" TO vantae_entrada;

-- Quem é a pessoa agora. Roda a cada pedido: desligamento e suspensão valem na hora.
CREATE FUNCTION contexto_do_usuario(p_usuario uuid)
RETURNS TABLE (papel papel_usuario, empresa_id uuid, colaborador_id uuid, termos_versao text, marca_id uuid, familiar boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.papel, u.empresa_id, c.id, c.termos_versao, u.marca_id, c.titular_id IS NOT NULL
    FROM usuario u
    LEFT JOIN empresa e ON e.id = u.empresa_id
    LEFT JOIN marca m ON m.id = u.marca_id
    LEFT JOIN colaborador c ON c.usuario_id = u.id AND c.situacao <> 'desligado'
   WHERE u.id = p_usuario
     AND (u.papel = 'admin' OR e.situacao = 'ativa' OR m.situacao = 'ativa')
     AND (u.papel <> 'colaborador' OR c.id IS NOT NULL)
$$;
REVOKE EXECUTE ON FUNCTION contexto_do_usuario(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION contexto_do_usuario(uuid) TO vantae_entrada;

-- Importação da lista do RH. Roda com o dono das tabelas porque precisa saber se o e-mail já tem acesso
-- em qualquer empresa. A empresa vem sempre do contexto, e a resposta não diz onde o e-mail está.
CREATE FUNCTION conferir_colaboradores(p_emails text[], p_cpfs bytea[])
RETURNS TABLE (posicao int, situacao text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF coalesce(ctx_papel(), '') NOT IN ('rh', 'folha') OR ctx_empresa() IS NULL THEN
    RAISE EXCEPTION 'somente_rh' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT l.posicao::int,
         CASE
           WHEN c.situacao = 'desligado' THEN 'desligada'
           WHEN u.id IS NOT NULL AND u.id IS DISTINCT FROM c.usuario_id THEN 'email_em_uso'
           WHEN c.id IS NULL THEN 'nova'
           WHEN l.email IS NULL THEN 'igual'  -- lista sem e-mail não apaga o que a pessoa já tem
           -- Quem recebe no e-mail entra na conta e vê onde a pessoa comprou. Por isso o RH só pede, e a pessoa confirma.
           -- A resposta é igual para conta ativada ou não, porque o RH só vê a adesão em número agregado.
           WHEN c.usuario_id IS NOT NULL AND c.email <> l.email THEN 'a_confirmar'
           WHEN c.usuario_id IS NULL THEN 'atualizada'
           ELSE 'igual'
         END
    FROM unnest(p_emails, p_cpfs) WITH ORDINALITY AS l (email, cpf, posicao)
    LEFT JOIN colaborador c ON c.empresa_id = ctx_empresa() AND c.titular_id IS NULL AND c.cpf_hmac = l.cpf
    LEFT JOIN usuario u ON u.email = l.email
   ORDER BY l.posicao;
END $$;

CREATE FUNCTION importar_colaboradores(p_emails text[], p_cpfs bytea[])
RETURNS TABLE (posicao int, situacao text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
#variable_conflict use_column
DECLARE v_posicoes int[]; v_situacoes text[];
BEGIN
  -- Uma importação por vez em cada empresa: dois envios simultâneos não duplicam ninguém.
  PERFORM 1 FROM empresa WHERE id = ctx_empresa() FOR UPDATE;
  SELECT array_agg(f.posicao ORDER BY f.posicao), array_agg(f.situacao ORDER BY f.posicao)
    INTO v_posicoes, v_situacoes FROM conferir_colaboradores(p_emails, p_cpfs) f;

  -- Só chega aqui quem ainda não tem acesso: vale o e-mail novo.
  UPDATE colaborador c SET email = l.email
    FROM unnest(p_emails, p_cpfs, v_situacoes) AS l (email, cpf, situacao)
   WHERE l.situacao = 'atualizada' AND c.empresa_id = ctx_empresa() AND c.titular_id IS NULL AND c.cpf_hmac = l.cpf AND c.usuario_id IS NULL;

  -- Vale o último pedido do RH. Repetir o mesmo não avisa a pessoa de novo; voltar ao e-mail atual cancela.
  DELETE FROM troca_de_email t USING unnest(p_emails, p_cpfs, v_situacoes) AS l (email, cpf, situacao), colaborador c
   WHERE l.situacao = 'igual' AND l.email IS NOT NULL AND c.empresa_id = ctx_empresa() AND c.titular_id IS NULL AND c.cpf_hmac = l.cpf AND t.colaborador_id = c.id;
  WITH pedida AS (
    INSERT INTO troca_de_email AS t (colaborador_id, empresa_id, email_novo)
    SELECT c.id, c.empresa_id, l.email
      FROM unnest(p_emails, p_cpfs, v_situacoes) AS l (email, cpf, situacao)
      JOIN colaborador c ON c.empresa_id = ctx_empresa() AND c.titular_id IS NULL AND c.cpf_hmac = l.cpf
     WHERE l.situacao = 'a_confirmar'
    ON CONFLICT (colaborador_id) DO UPDATE SET email_novo = excluded.email_novo, pedida_em = now(), avisada_em = NULL
      WHERE t.email_novo <> excluded.email_novo
    RETURNING t.colaborador_id
  )
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
  SELECT ctx_empresa(), ctx_ator(), 'colaborador.troca_pedida', colaborador_id FROM pedida;

  -- Cria o acesso de quem ainda não tem e liga à pessoa. Sem e-mail, a pessoa cria o próprio acesso pelo convite.
  INSERT INTO usuario (email, papel, empresa_id)
  SELECT l.email, 'colaborador', ctx_empresa()
    FROM unnest(p_emails, p_cpfs, v_situacoes) AS l (email, cpf, situacao)
    LEFT JOIN colaborador c ON c.empresa_id = ctx_empresa() AND c.titular_id IS NULL AND c.cpf_hmac = l.cpf
   WHERE (l.situacao = 'nova' AND l.email IS NOT NULL) OR (l.situacao = 'atualizada' AND c.usuario_id IS NULL);

  INSERT INTO colaborador (empresa_id, usuario_id, email, cpf_hmac)
  SELECT ctx_empresa(), u.id, l.email, l.cpf
    FROM unnest(p_emails, p_cpfs, v_situacoes) AS l (email, cpf, situacao)
    LEFT JOIN usuario u ON u.email = l.email
   WHERE l.situacao = 'nova';

  UPDATE colaborador c SET usuario_id = u.id
    FROM usuario u
   WHERE c.empresa_id = ctx_empresa() AND c.usuario_id IS NULL AND c.situacao <> 'desligado'
     AND u.empresa_id = c.empresa_id AND u.papel = 'colaborador' AND u.email = c.email;

  RETURN QUERY SELECT * FROM unnest(v_posicoes, v_situacoes);
END $$;
-- A pessoa entrou com o e-mail atual e responde ao pedido do RH. O histórico continua com ela.
CREATE FUNCTION responder_troca_de_email(p_email text, p_aceita boolean) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_colaborador colaborador;
BEGIN
  IF ctx_papel() IS DISTINCT FROM 'colaborador' THEN
    RAISE EXCEPTION 'somente_colaborador' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_colaborador FROM colaborador
   WHERE id = ctx_colaborador() AND empresa_id = ctx_empresa() AND situacao <> 'desligado' FOR UPDATE;
  IF NOT FOUND THEN RETURN 'mudou'; END IF;
  DELETE FROM troca_de_email WHERE colaborador_id = v_colaborador.id AND email_novo = p_email;
  IF NOT FOUND THEN RETURN 'mudou'; END IF;

  IF p_aceita THEN
    BEGIN
      UPDATE usuario SET email = p_email, atualizado_em = now() WHERE id = v_colaborador.usuario_id;
    EXCEPTION WHEN unique_violation THEN
      RETURN 'email_em_uso';
    END;
    UPDATE colaborador SET email = p_email WHERE id = v_colaborador.id;
    DELETE FROM sessao WHERE usuario_id = v_colaborador.usuario_id;
  END IF;
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
  VALUES (v_colaborador.empresa_id, ctx_ator(),
          CASE WHEN p_aceita THEN 'colaborador.email_trocado' ELSE 'colaborador.troca_recusada' END, v_colaborador.id);
  RETURN CASE WHEN p_aceita THEN 'trocado' ELSE 'recusado' END;
END $$;
REVOKE EXECUTE ON FUNCTION responder_troca_de_email(text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION responder_troca_de_email(text, boolean) TO vantae_app;
REVOKE EXECUTE ON FUNCTION conferir_colaboradores(text[], bytea[]), importar_colaboradores(text[], bytea[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION conferir_colaboradores(text[], bytea[]), importar_colaboradores(text[], bytea[]) TO vantae_app;

-- Entrada pelo convite da empresa, para quem o RH cadastrou sem e-mail. São as únicas portas da entrada para estes dados.
CREATE FUNCTION empresa_do_convite(p_convite text) RETURNS TABLE (id uuid, nome text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT e.id, e.nome FROM divulgacao d JOIN empresa e ON e.id = d.empresa_id
   WHERE d.convite = p_convite AND e.situacao = 'ativa'
$$;

-- Devolve 'codigo' se o código pode ser enviado, 'ja_tem_conta' se o e-mail já entra no clube, ou NULL se o CPF não está
-- à espera do convite. A tela não mostra a diferença; só quem lê o e-mail a conhece.
CREATE FUNCTION pedir_entrada_por_convite(p_convite text, p_cpf bytea, p_email text, p_codigo bytea) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_colaborador colaborador;
BEGIN
  SELECT c.* INTO v_colaborador FROM colaborador c JOIN empresa_do_convite(p_convite) e ON e.id = c.empresa_id
   WHERE c.cpf_hmac = p_cpf AND c.titular_id IS NULL AND c.usuario_id IS NULL AND c.situacao <> 'desligado' FOR UPDATE OF c;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM usuario WHERE email = p_email) THEN RETURN 'ja_tem_conta'; END IF;
  -- E-mail que ninguém confirmou não fica guardado. O SKIP LOCKED evita que dois pedidos esperem um pelo outro.
  DELETE FROM entrada_por_convite WHERE (colaborador_id, email) IN
    (SELECT x.colaborador_id, x.email FROM entrada_por_convite x WHERE x.expira_em <= now() FOR UPDATE SKIP LOCKED);
  DELETE FROM entrada_por_convite WHERE colaborador_id = v_colaborador.id AND email = p_email;
  INSERT INTO entrada_por_convite VALUES (v_colaborador.id, v_colaborador.empresa_id, p_email, p_codigo, now() + interval '10 minutes');
  RETURN 'codigo';
END $$;

-- Cria o acesso de quem provou que o e-mail é seu. A linha travada faz dois envios simultâneos criarem um só.
CREATE FUNCTION confirmar_entrada_por_convite(p_convite text, p_cpf bytea, p_email text, p_codigo bytea) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_colaborador colaborador; v_usuario uuid;
BEGIN
  SELECT c.* INTO v_colaborador FROM colaborador c JOIN empresa_do_convite(p_convite) e ON e.id = c.empresa_id
   WHERE c.cpf_hmac = p_cpf AND c.titular_id IS NULL AND c.usuario_id IS NULL AND c.situacao <> 'desligado' FOR UPDATE OF c;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM entrada_por_convite
   WHERE colaborador_id = v_colaborador.id AND email = p_email AND codigo = p_codigo AND expira_em > now();
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO usuario (email, papel, empresa_id) VALUES (p_email, 'colaborador', v_colaborador.empresa_id)
  ON CONFLICT (email) DO NOTHING RETURNING id INTO v_usuario;
  IF v_usuario IS NULL THEN RETURN false; END IF;
  UPDATE colaborador SET usuario_id = v_usuario, email = p_email, convite_em = now() WHERE id = v_colaborador.id;
  DELETE FROM entrada_por_convite WHERE colaborador_id = v_colaborador.id;
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
  VALUES (v_colaborador.empresa_id, 'colaborador:' || v_usuario, 'colaborador.entrou_pelo_convite', v_colaborador.id);
  RETURN true;
END $$;

-- Outra pessoa usou o CPF, ou quem entrou perdeu o e-mail: o RH refaz a entrada. A conta anterior acaba na hora,
-- e o que ela usou não aparece para quem entrar depois. Só vale para quem entrou pelo convite.
CREATE FUNCTION refazer_entrada_por_convite(p_colaborador text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_colaborador colaborador;
BEGIN
  IF ctx_papel() IS DISTINCT FROM 'rh' THEN RAISE EXCEPTION 'somente_rh' USING ERRCODE = '42501'; END IF;
  SELECT * INTO v_colaborador FROM colaborador
   WHERE id::text = p_colaborador AND empresa_id = ctx_empresa() AND titular_id IS NULL AND situacao <> 'desligado'
     AND convite_em IS NOT NULL AND usuario_id IS NOT NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  -- O gatilho do desligamento cancela os cupons e apaga sessões, perfil e favoritos.
  UPDATE colaborador SET situacao = 'desligado' WHERE id = v_colaborador.id;
  UPDATE colaborador SET situacao = 'convidado', usuario_id = NULL, email = NULL, convite_em = clock_timestamp(),
         termos_aceitos_em = NULL, termos_versao = NULL WHERE id = v_colaborador.id;
  DELETE FROM usuario WHERE id = v_colaborador.usuario_id;
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
  VALUES (v_colaborador.empresa_id, ctx_ator(), 'colaborador.convite_refeito', v_colaborador.id);
  RETURN true;
END $$;

REVOKE EXECUTE ON FUNCTION empresa_do_convite(text), pedir_entrada_por_convite(text, bytea, text, bytea),
  confirmar_entrada_por_convite(text, bytea, text, bytea), refazer_entrada_por_convite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION empresa_do_convite(text), pedir_entrada_por_convite(text, bytea, text, bytea),
  confirmar_entrada_por_convite(text, bytea, text, bytea) TO vantae_entrada;
GRANT EXECUTE ON FUNCTION refazer_entrada_por_convite(text) TO vantae_app;

-- Familiares. O funcionário convida, e a pessoa entra com o próprio CPF e um e-mail confirmado por código.
-- Travas sempre na mesma ordem: o funcionário antes do convite. Assim, um desligamento simultâneo espera ou vence.

-- False se quem pede é familiar, não ativou a conta ou já chegou ao limite. Convite sem resposta também ocupa lugar.
CREATE FUNCTION convidar_familiar(p_apelido text, p_codigo text, p_limite int) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_convite uuid;
BEGIN
  PERFORM 1 FROM colaborador
   WHERE ctx_papel() = 'colaborador' AND id = ctx_colaborador() AND empresa_id = ctx_empresa()
     AND titular_id IS NULL AND situacao = 'ativo' FOR UPDATE;
  IF NOT FOUND OR (SELECT count(*) FROM convite_familiar WHERE titular_id = ctx_colaborador()) >= p_limite THEN RETURN false; END IF;
  INSERT INTO convite_familiar (titular_id, empresa_id, apelido, codigo, expira_em)
  VALUES (ctx_colaborador(), ctx_empresa(), p_apelido, p_codigo, now() + interval '7 days') RETURNING id INTO v_convite;
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id) VALUES (ctx_empresa(), ctx_ator(), 'familiar.convidado', v_convite);
  RETURN true;
END $$;

-- Cancela o convite ou, se a pessoa já entrou, tira o acesso dela na hora.
CREATE FUNCTION remover_familiar(p_convite text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_convite uuid;
BEGIN
  IF ctx_papel() IS DISTINCT FROM 'colaborador' THEN RETURN false; END IF;
  DELETE FROM convite_familiar WHERE id::text = p_convite AND titular_id = ctx_colaborador() AND familiar_id IS NULL RETURNING id INTO v_convite;
  IF FOUND THEN
    INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id) VALUES (ctx_empresa(), ctx_ator(), 'familiar.convite_cancelado', v_convite);
    RETURN true;
  END IF;
  UPDATE colaborador SET situacao = 'desligado'
   WHERE situacao <> 'desligado'
     AND id = (SELECT familiar_id FROM convite_familiar WHERE id::text = p_convite AND titular_id = ctx_colaborador());
  RETURN FOUND;
END $$;

-- O convite só vale enquanto quem convidou tem acesso.
CREATE FUNCTION convite_de_familiar(p_codigo text) RETURNS TABLE (id uuid, titular_id uuid, empresa_id uuid, empresa text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT f.id, f.titular_id, f.empresa_id, e.nome
    FROM convite_familiar f JOIN colaborador c ON c.id = f.titular_id JOIN empresa e ON e.id = f.empresa_id
   WHERE f.codigo = p_codigo AND f.expira_em > now() AND c.situacao = 'ativo' AND e.situacao = 'ativa'
$$;

-- Devolve 'codigo' se o código pode ser enviado, 'ja_participa' se o e-mail ou o CPF já tem conta, ou NULL se o convite não vale.
-- A tela não mostra a diferença; só quem lê o e-mail a conhece.
CREATE FUNCTION pedir_entrada_de_familiar(p_codigo text, p_cpf bytea, p_email text, p_prova bytea) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_convite record;
BEGIN
  SELECT * INTO v_convite FROM convite_de_familiar(p_codigo);
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF EXISTS (SELECT 1 FROM usuario WHERE email = p_email)
     OR EXISTS (SELECT 1 FROM colaborador WHERE empresa_id = v_convite.empresa_id AND cpf_hmac = p_cpf AND situacao <> 'desligado') THEN
    RETURN 'ja_participa';
  END IF;
  UPDATE convite_familiar SET prova = p_prova, prova_expira_em = now() + interval '10 minutes' WHERE id = v_convite.id AND familiar_id IS NULL;
  RETURN 'codigo';
END $$;

-- Cria o acesso de quem provou que o e-mail é seu. O convite deixa de valer: dois envios simultâneos criam um só acesso.
CREATE FUNCTION confirmar_entrada_de_familiar(p_codigo text, p_cpf bytea, p_email text, p_prova bytea) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_convite record; v_usuario uuid; v_familiar uuid;
BEGIN
  SELECT * INTO v_convite FROM convite_de_familiar(p_codigo);
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM colaborador WHERE id = v_convite.titular_id AND situacao = 'ativo' FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  PERFORM 1 FROM convite_familiar WHERE id = v_convite.id AND familiar_id IS NULL AND prova = p_prova AND prova_expira_em > now() FOR UPDATE;
  IF NOT FOUND OR EXISTS (SELECT 1 FROM colaborador WHERE empresa_id = v_convite.empresa_id AND cpf_hmac = p_cpf AND situacao <> 'desligado') THEN
    RETURN false;
  END IF;
  BEGIN
    INSERT INTO usuario (email, papel, empresa_id) VALUES (p_email, 'colaborador', v_convite.empresa_id) RETURNING id INTO v_usuario;
    -- Quem já foi familiar nesta empresa volta à mesma linha, por causa do limite por pessoa. Não vê o que a conta anterior usou.
    UPDATE colaborador SET usuario_id = v_usuario, email = p_email, titular_id = v_convite.titular_id, situacao = 'convidado',
           convite_em = clock_timestamp(), termos_aceitos_em = NULL, termos_versao = NULL
     WHERE empresa_id = v_convite.empresa_id AND cpf_hmac = p_cpf AND titular_id IS NOT NULL AND situacao = 'desligado'
    RETURNING id INTO v_familiar;
    IF NOT FOUND THEN
      INSERT INTO colaborador (empresa_id, titular_id, usuario_id, email, cpf_hmac, convite_em)
      VALUES (v_convite.empresa_id, v_convite.titular_id, v_usuario, p_email, p_cpf, now()) RETURNING id INTO v_familiar;
    END IF;
  EXCEPTION WHEN unique_violation THEN
    RETURN false;  -- o mesmo e-mail ou CPF entrou por outro convite neste instante
  END;
  UPDATE convite_familiar SET familiar_id = v_familiar, codigo = NULL, expira_em = NULL, prova = NULL, prova_expira_em = NULL
   WHERE id = v_convite.id;
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
  VALUES (v_convite.empresa_id, 'colaborador:' || v_usuario, 'familiar.entrou', v_familiar);
  RETURN true;
END $$;

REVOKE EXECUTE ON FUNCTION convidar_familiar(text, text, int), remover_familiar(text), convite_de_familiar(text),
  pedir_entrada_de_familiar(text, bytea, text, bytea), confirmar_entrada_de_familiar(text, bytea, text, bytea) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION convidar_familiar(text, text, int), remover_familiar(text) TO vantae_app;
GRANT EXECUTE ON FUNCTION convite_de_familiar(text), pedir_entrada_de_familiar(text, bytea, text, bytea),
  confirmar_entrada_de_familiar(text, bytea, text, bytea) TO vantae_entrada;

-- De quem é a chave que o sistema de folha enviou. Empresa suspensa não recebe nada.
CREATE FUNCTION ligacao_da_chave(p_chave bytea) RETURNS TABLE (id uuid, empresa_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT l.id, l.empresa_id FROM ligacao_da_folha l JOIN empresa e ON e.id = l.empresa_id
   WHERE l.chave = p_chave AND e.situacao = 'ativa'
$$;

-- O login ligado para o domínio de um e-mail. Não olha se o e-mail está cadastrado, a não ser para deixar de fora
-- quem não é da empresa: o Parceiro com e-mail do mesmo domínio continua entrando por código.
CREATE FUNCTION login_do_email(p_email text)
RETURNS TABLE (empresa_id uuid, emissor text, cliente text, segredo_cifrado bytea, obrigatorio boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT l.empresa_id, l.emissor, l.cliente, l.segredo_cifrado, l.obrigatorio
    FROM dominio_do_login d
    JOIN login_da_empresa l ON l.empresa_id = d.empresa_id
    JOIN empresa e ON e.id = l.empresa_id AND e.situacao = 'ativa'
   WHERE d.dominio = split_part(p_email, '@', 2)
     AND NOT EXISTS (SELECT 1 FROM usuario u WHERE u.email = p_email AND u.empresa_id IS DISTINCT FROM l.empresa_id)
$$;

-- A empresa confirmou o e-mail. Só entra quem o RH cadastrou nesta empresa, com e-mail de um domínio dela, e não foi desligado.
-- O familiar não: quem o convidou foi o funcionário, e a empresa não sabe dele.
CREATE FUNCTION pode_entrar_pelo_login(p_empresa uuid, p_email text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (
    SELECT 1 FROM login_do_email(p_email) l
      JOIN usuario u ON u.email = p_email AND u.empresa_id = l.empresa_id
     CROSS JOIN LATERAL contexto_do_usuario(u.id) x
     WHERE l.empresa_id = p_empresa AND NOT x.familiar)
$$;
REVOKE EXECUTE ON FUNCTION ligacao_da_chave(bytea), login_do_email(text), pode_entrar_pelo_login(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ligacao_da_chave(bytea), login_do_email(text), pode_entrar_pelo_login(uuid, text) TO vantae_entrada;

-- Entrada com senha, para o site que não envia e-mail. Ver docs/decisoes/0016-entrada-com-senha.md.
-- Ninguém lê estas tabelas direto: só as funções abaixo.
CREATE TABLE senha (
  usuario_id  uuid PRIMARY KEY REFERENCES usuario ON DELETE CASCADE,
  resumo      text NOT NULL CHECK (resumo LIKE 'scrypt$%'),  -- nunca a senha
  criada_em   timestamptz NOT NULL DEFAULT now()
);
-- Endereço que a equipe entrega à pessoa para ela criar a senha. Um por conta, e vale uma vez só.
CREATE TABLE link_de_acesso (
  usuario_id  uuid PRIMARY KEY REFERENCES usuario ON DELETE CASCADE,
  resumo      bytea NOT NULL UNIQUE CHECK (octet_length(resumo) = 32),  -- SHA-256 do código, que só aparece na tela
  expira_em   timestamptz NOT NULL
);

-- O CPF é protegido com o id da empresa: para achar a pessoa, a aplicação calcula o resumo em cada uma.
CREATE FUNCTION empresas_para_entrar() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS
  $$ SELECT id FROM empresa WHERE situacao = 'ativa' $$;

-- Contas com senha que podem ser de quem digitou. A matrícula se repete entre empresas: quem decide é a senha.
CREATE FUNCTION contas_para_entrar(p_email text, p_cnpj text, p_cpfs bytea[], p_matricula text)
RETURNS TABLE (id uuid, email text, resumo text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.id, u.email, s.resumo
    FROM usuario u JOIN senha s ON s.usuario_id = u.id
   WHERE EXISTS (SELECT 1 FROM contexto_do_usuario(u.id))
     AND (u.email = p_email
       OR u.empresa_id IN (SELECT e.id FROM empresa e WHERE e.cnpj = p_cnpj AND u.papel = 'rh')
       OR u.marca_id IN (SELECT m.id FROM marca m WHERE m.cnpj = p_cnpj)
       OR u.id IN (SELECT c.usuario_id FROM colaborador c WHERE c.cpf_hmac = ANY (p_cpfs) OR c.matricula = p_matricula))
   ORDER BY u.criado_em, u.id LIMIT 20
$$;

-- Primeiro acesso pelo convite da empresa. False se os dados não batem com a lista do RH ou se a conta já foi usada:
-- senão, quem sabe o CPF de um colega trocaria a senha dele.
CREATE FUNCTION criar_senha_pelo_convite(p_convite text, p_cpf bytea, p_matricula text, p_email text, p_resumo text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_achados uuid[]; v_colaborador colaborador; v_usuario uuid;
BEGIN
  SELECT array_agg(c.id) INTO v_achados FROM colaborador c JOIN empresa_do_convite(p_convite) e ON e.id = c.empresa_id
   WHERE (c.cpf_hmac = p_cpf OR c.matricula = p_matricula) AND c.titular_id IS NULL;
  -- O CPF de uma pessoa pode ser igual à matrícula de outra: na dúvida, ninguém entra.
  IF cardinality(v_achados) IS DISTINCT FROM 1 THEN RETURN false; END IF;
  SELECT * INTO v_colaborador FROM colaborador WHERE id = v_achados[1] AND situacao = 'convidado' FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  v_usuario := v_colaborador.usuario_id;
  IF v_usuario IS NULL THEN
    INSERT INTO usuario (email, papel, empresa_id) VALUES (p_email, 'colaborador', v_colaborador.empresa_id)
    ON CONFLICT (email) DO NOTHING RETURNING id INTO v_usuario;
    IF v_usuario IS NULL THEN RETURN false; END IF;
  ELSIF v_colaborador.email IS DISTINCT FROM p_email THEN
    RETURN false;
  END IF;
  INSERT INTO senha (usuario_id, resumo) VALUES (v_usuario, p_resumo) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE colaborador SET usuario_id = v_usuario, email = p_email, convite_em = clock_timestamp() WHERE id = v_colaborador.id;
  DELETE FROM entrada_por_convite WHERE colaborador_id = v_colaborador.id;
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
  VALUES (v_colaborador.empresa_id, 'colaborador:' || v_usuario, 'colaborador.entrou_pelo_convite', v_colaborador.id);
  RETURN true;
END $$;

-- O convite de familiar já vale para uma pessoa só. p_prova é sorteada pela aplicação a cada pedido.
CREATE FUNCTION criar_senha_de_familiar(p_codigo text, p_cpf bytea, p_email text, p_prova bytea, p_resumo text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF pedir_entrada_de_familiar(p_codigo, p_cpf, p_email, p_prova) IS DISTINCT FROM 'codigo'
     OR NOT confirmar_entrada_de_familiar(p_codigo, p_cpf, p_email, p_prova) THEN RETURN false; END IF;
  INSERT INTO senha (usuario_id, resumo) SELECT id, p_resumo FROM usuario WHERE email = p_email;
  RETURN true;
END $$;

-- Só a equipe. O RH não pode: criaria uma senha para a conta do funcionário e veria onde ele compra.
CREATE FUNCTION criar_link_de_acesso(p_email text, p_resumo bytea) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_usuario usuario;
BEGIN
  IF ctx_papel() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'somente_admin' USING ERRCODE = '42501'; END IF;
  SELECT * INTO v_usuario FROM usuario u WHERE u.email = p_email AND EXISTS (SELECT 1 FROM contexto_do_usuario(u.id));
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO link_de_acesso VALUES (v_usuario.id, p_resumo, now() + interval '7 days')
  ON CONFLICT (usuario_id) DO UPDATE SET resumo = excluded.resumo, expira_em = excluded.expira_em;
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
  VALUES (v_usuario.empresa_id, ctx_ator(), 'acesso.link_criado', v_usuario.id);
  RETURN true;
END $$;

CREATE FUNCTION conta_do_link(p_resumo bytea) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.email FROM link_de_acesso l JOIN usuario u ON u.id = l.usuario_id
   WHERE l.resumo = p_resumo AND l.expira_em > now() AND EXISTS (SELECT 1 FROM contexto_do_usuario(u.id))
$$;

-- Grava a senha e derruba as sessões abertas. Devolve o e-mail da conta, ou NULL se o link não vale mais.
CREATE FUNCTION usar_link_de_acesso(p_link bytea, p_resumo text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_email text := conta_do_link(p_link); v_usuario uuid;
BEGIN
  IF v_email IS NULL THEN RETURN NULL; END IF;
  DELETE FROM link_de_acesso WHERE resumo = p_link RETURNING usuario_id INTO v_usuario;
  IF NOT FOUND THEN RETURN NULL; END IF;  -- outro envio usou o link neste instante
  INSERT INTO senha AS s (usuario_id, resumo) VALUES (v_usuario, p_resumo)
  ON CONFLICT (usuario_id) DO UPDATE SET resumo = excluded.resumo, criada_em = now();
  DELETE FROM sessao WHERE usuario_id = v_usuario;
  INSERT INTO registro_auditoria (empresa_id, ator, acao, alvo_id)
  SELECT u.empresa_id, u.papel || ':' || u.id, 'acesso.senha_criada', u.id FROM usuario u WHERE u.id = v_usuario;
  RETURN v_email;
END $$;

REVOKE EXECUTE ON FUNCTION empresas_para_entrar(), contas_para_entrar(text, text, bytea[], text),
  criar_senha_pelo_convite(text, bytea, text, text, text), criar_senha_de_familiar(text, bytea, text, bytea, text),
  criar_link_de_acesso(text, bytea), conta_do_link(bytea), usar_link_de_acesso(bytea, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION empresas_para_entrar(), contas_para_entrar(text, text, bytea[], text),
  criar_senha_pelo_convite(text, bytea, text, text, text), criar_senha_de_familiar(text, bytea, text, bytea, text),
  conta_do_link(bytea), usar_link_de_acesso(bytea, text) TO vantae_entrada;
GRANT EXECUTE ON FUNCTION criar_link_de_acesso(text, bytea) TO vantae_admin;
