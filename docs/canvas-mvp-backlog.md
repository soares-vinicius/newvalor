# Vantaê: Canvas, MVP e backlog ágil

25 de dezembro de 2026

## Termo de abertura

O Vantaê é um clube de descontos para colaboradores, contratado pelo RH, e será construído em 5 sprints de duas semanas. Ele tem duas funções: propor um concorrente viável para a New Value e servir de portfólio em desenvolvimento e gestão de projetos.

| Item | Definição |
| --- | --- |
| Objetivo | Colocar no ar uma demonstração completa, do convite do RH ao cupom usado |
| Prazo | 4 de janeiro a 12 de março de 2027 |
| Tamanho | 22 histórias, 94 pontos |
| Sucesso | 4 de 5 pessoas geram um cupom sem ajuda |
| Fora do escopo | Venda real, pagamento e uso de marcas verdadeiras |
| Restrições | Dados fictícios e hospedagem de baixo custo |

O nome junta “vantagem” e “aí”. Uma busca simples na internet não achou empresa igual, mas a consulta ao INPI ainda precisa ser feita.

O contexto de mercado está no [plano de negócios](plano-de-negocios.md), e as regras para agentes de IA, nos [primeiros passos](primeiros-passos-com-ia.md).

### O que cada material comprova

| Material | Vaga de desenvolvimento | Vaga de gestão |
| --- | --- | --- |
| Canvas e plano de negócios | Entende o problema antes de codar | Liga entrega a resultado financeiro |
| Backlog com critérios de aceite | Trabalha com requisito testável | Prioriza e controla escopo |
| UML e arquitetura com MCP | Modela e integra sistemas | Conversa com a área técnica |
| Código, testes e demonstração | Entrega software que funciona | Mostra resultado, não só documento |
| Registro de riscos e decisões | Justifica escolhas técnicas | Conduz projeto com transparência |

Em entrevista, apresente como projeto próprio com dados simulados. A projeção financeira é um estudo, não um resultado alcançado, e o uso de agentes de IA deve ser dito abertamente.

## Business Model Canvas

| Bloco | Conteúdo |
| --- | --- |
| Clientes | Empresas de 200 a 2.000 pessoas; seus colaboradores; marcas e lojas da região |
| Proposta de valor | RH: economia provada todo mês. Pessoa: cupom que funciona perto do trabalho. Marca: venda medida, sem baixar o preço ao público |
| Canais | Venda direta ao RH; site no celular; comunicado do RH |
| Relacionamento | Implantação guiada; relatório mensal; ajuda por e-mail |
| Receitas | Assinatura da empresa: R$ 4,00 por pessoa ao mês. Comissão das marcas: R$ 0,45. São hipóteses |
| Recursos | Plataforma; rede de ofertas; equipe comercial |
| Atividades | Negociar ofertas; ativar pessoas; medir a economia |
| Parcerias | Marcas com ofertas; redes de afiliados; comércio local; entidades de RH |
| Custos | Equipe e vendas (a maior parte); tecnologia e atendimento: R$ 0,50 por pessoa; tributos |

Parcerias · Marcas com ofertas · Redes de afiliados · Comércio local · Entidades de RH\
Atividades · Negociar ofertas · Ativar pessoas · Medir a economia\
Recursos · Plataforma · Rede de ofertas · Equipe comercial\
Clientes · Empresas de 200 · a 2.000 pessoas · Colaboradores · dessas empresas · Marcas e lojas · da região\
Relacionamento · Implantação guiada · Relatório mensal · Ajuda por e-mail\
Canais · Venda direta ao RH · Site no celular · Comunicado do RH\
Custos · Equipe e vendas: a maior parte · Tecnologia e atendimento: R\$ 0,50 por pessoa · Tributos\
Receitas · Assinatura da empresa: R\$ 4,00 por pessoa ao mês · Comissão das marcas: R\$ 0,45 por pessoa ao mês\
Proposta de valor · Para o RH · Economia provada · todo mês · Para a pessoa · Cupom que funciona · perto do trabalho · Para a marca · Venda medida, sem · baixar o preço ao · público

A hipótese mais frágil é a assinatura, porque há clubes sem custo adicional para a empresa. Ela deve ser testada em entrevistas com RH antes das demais.

## Escopo do MVP

O MVP prova um único percurso: o RH libera o acesso, a pessoa usa um cupom na loja e o RH enxerga a economia.

| Quem usa | Consegue fazer |
| --- | --- |
| Parceiro (marca) | Cadastrar lojas, criar promoções e pausar as próprias |
| Colaborador | Entrar com código, buscar oferta, gerar cupom, ver economia |
| RH | Cadastrar pessoas, bloquear desligados, ver promoções, ver painel e baixar relatório |
| Atendente da loja | Confirmar se o cupom vale, com o código da loja |
| Administrador interno | Cadastrar empresas e marcas, convidar o Parceiro e aprovar promoções |
| Assistente de IA | Consultar ofertas e números agregados por MCP, sem alterar nada |

**Fica para depois:** bonificação em pontos, campanhas e relatórios para o Parceiro, app nas lojas, login corporativo, integração com folha e pagamento.

## Backlog e sprints

Cada sprint termina com algo que dá para mostrar. Os critérios de aceite, as datas e as dependências de cada história estão nas issues do repositório e no arquivo [backlog.csv](backlog.csv), que pode ser importado em Jira, ClickUp ou similar.

| Sprint | Datas em 2027 | Meta | Pontos |
| --- | --- | --- | --- |
| 1 | 4 a 15 jan | Entrar com segurança, com dados isolados por empresa | 18 |
| 2 | 18 a 29 jan | RH libera e bloqueia pessoas | 17 |
| 3 | 1 a 12 fev | Parceiro publica e a pessoa encontra uma oferta | 23 |
| 4 | 15 a 26 fev | Cupom gerado e usado na loja | 16 |
| 5 | 1 a 12 mar | RH vê o resultado e a demonstração vai ao ar | 20 |

A sprint 3 já era a mais curta, por causa do Carnaval, e subiu de 16 para 23 pontos com o perfil do Parceiro. Se não couber, o cadastro de uma pessoa por vez (VT-22) sai primeiro. A sprint 5 está no limite e pode crescer até 6 pontos, por causa do fechamento mensal (VT-16) e da autorização do MCP (VT-18). Se não couber, a consulta por MCP e o relatório para baixar saem primeiro.

| ID | História | Sprint | Pontos |
| --- | --- | --- | --- |
| VT-01 | Base do projeto com testes em cada mudança | 1 | 5 |
| VT-02 | Isolar os dados de cada empresa | 1 | 5 |
| VT-03 | Entrar com código por e-mail | 1 | 5 |
| VT-04 | Registrar ações sensíveis | 1 | 3 |
| VT-05 | Cadastrar empresa | 2 | 3 |
| VT-06 | Importar colaboradores por planilha | 2 | 8 |
| VT-07 | Bloquear colaborador desligado | 2 | 3 |
| VT-08 | Ativar conta e aceitar os termos | 2 | 3 |
| VT-09 | Cadastrar marca e convidar o Parceiro | 3 | 5 |
| VT-10 | Parceiro cria e envia promoção | 3 | 8 |
| VT-11 | Buscar oferta | 3 | 5 |
| VT-12 | Ver as regras da oferta | 3 | 3 |
| VT-13 | Gerar cupom | 4 | 8 |
| VT-14 | Validar cupom na loja | 4 | 5 |
| VT-15 | Ver histórico e economia | 4 | 3 |
| VT-16 | Ver painel do RH | 5 | 5 |
| VT-17 | Baixar relatório mensal | 5 | 2 |
| VT-18 | Consultar por assistente de IA (MCP) | 5 | 5 |
| VT-19 | Montar dados de demonstração | 5 | 2 |
| VT-20 | Revisar segurança e acessibilidade | 5 | 3 |
| VT-21 | Testar com 5 pessoas e publicar o caso | 5 | 3 |
| VT-22 | Cadastrar um colaborador por vez | 3 | 2 |

As estimativas são minhas e servem de ponto de partida. A equipe deve refazê-las na primeira reunião de planejamento.

## Gestão ágil

O trabalho segue Scrum, com quadro de cinco colunas: a fazer, em andamento, em revisão, em teste e pronto. Cada pessoa mantém no máximo duas histórias abertas.

| Encontro | Quando | Duração | Saída |
| --- | --- | --- | --- |
| Planejamento | Primeira segunda da sprint | 1h30 | Meta e histórias da sprint |
| Alinhamento | Todo dia | 15 min | Impedimentos com responsável |
| Refinamento | Quarta da segunda semana | 45 min | Próximas histórias prontas |
| Demonstração | Última sexta | 45 min | Aceite ou ajuste |
| Retrospectiva | Após a demonstração | 30 min | Uma melhoria para testar |

### Pronta para começar

- A história cabe em uma sprint e tem critério de aceite verificável.
- As dependências foram entregues.
- A tela ou o fluxo foi combinado.

### Pronta de verdade

- Os critérios de aceite passam em testes automáticos.
- Outra pessoa, ou um agente em sessão nova, revisou o código.
- A tela funciona em 390 px e por teclado.
- A mudança está no ambiente de demonstração.

### Responsabilidades

R executa, A responde pelo resultado, C é consultado e I é informado.

| Atividade | Dono do produto | Gestor do projeto | Desenvolvimento | Qualidade |
| --- | --- | --- | --- | --- |
| Prioridade do backlog | A, R | C | C | I |
| Prazo, riscos e impedimentos | C | A, R | C | C |
| Estimativa | C | I | A, R | C |
| Arquitetura e código | I | I | A, R | C |
| Testes de aceite | A | I | C | R |
| Publicação | A | C | R | C |

Em equipe pequena, uma pessoa acumula papéis, mas quem escreve o código não aprova a própria mudança.

### Acompanhamento

| Medida | Alerta | Ação |
| --- | --- | --- |
| Pontos entregues contra o planejado | Abaixo de 80% | Reduzir a próxima sprint |
| Tempo de uma história em andamento | Mais de 4 dias | Dividir ou pedir ajuda |
| Falhas graves abertas | 1 ou mais | Parar histórias novas |
| Mudança de escopo na sprint | Qualquer entrada | Sai algo do mesmo tamanho |

### Mensagem de início para a equipe

Rascunho, ainda não enviado:

```text
Olá, equipe!

Vamos construir o Vantaê, um clube de descontos que o RH oferece aos
colaboradores. Em 10 semanas, queremos mostrar o percurso completo: o RH
libera o acesso, a pessoa usa um cupom e o RH vê a economia.

Começamos em 4 de janeiro, com 5 sprints de duas semanas.

Antes do planejamento, peço que cada um:
1. leia o escopo do MVP e as histórias VT-01 a VT-04;
2. traga dúvidas e a sua própria estimativa;
3. informe os dias em que não estará disponível até 12 de março.

No planejamento, fechamos a meta da sprint 1 e quem faz o quê.
```
