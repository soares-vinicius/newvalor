# Vantaê: primeiros passos com agentes de IA

25 de dezembro de 2026

O primeiro passo é colocar no repositório as regras que todo agente vai seguir. Só depois se pede código, uma tarefa por vez, com teste automático em cada entrega.

Aqui, harness é o conjunto que cerca o modelo de IA: instruções, ferramentas permitidas, testes e pontos de aprovação humana. Este guia prepara a construção do produto com agentes como o Claude Code. O contexto de negócio está no [plano de negócios](plano-de-negocios.md).

## Ordem do trabalho

1. **Antes de 4 de janeiro:** gravar as instruções no repositório e aprovar a especificação da primeira versão.
2. **Sprint 1, 4 a 15 de janeiro:** base do projeto, testes, isolamento por empresa e entrada.
3. **Sprint 2, 18 a 29 de janeiro:** empresas e importação da lista do RH.
4. **Sprint 3, 1 a 12 de fevereiro:** marcas, lojas e ofertas.
5. **Sprint 4, 15 a 26 de fevereiro:** geração e validação de cupom.
6. **Sprint 5, 1 a 12 de março:** painel do RH, consulta por MCP, revisão de segurança e demonstração.

As entrevistas com RH acontecem em paralelo e servem para testar a hipótese de preço.

## O que construir

A primeira versão é um site que funciona bem no celular, com três áreas: colaborador, RH e administração interna. App nas lojas fica para depois do piloto.

| Parte | Escolha proposta | Motivo |
| --- | --- | --- |
| Site e servidor | Next.js com TypeScript | Um só projeto, bem conhecido pelos agentes |
| Banco de dados | Postgres | Permite isolar os dados de cada empresa |
| Hospedagem | Vercel e Neon | Cria um ambiente de teste por mudança |
| Testes | Vitest e Playwright | Testam regras e telas |
| Entrada | Código enviado por e-mail | Evita guardar senha |

### Dados principais

| Registro | Guarda |
| --- | --- |
| Empresa | Nome, contrato, situação |
| Colaborador | Empresa, e-mail, identificador protegido, situação |
| Marca | Nome, contato, regras de uso |
| Oferta | Marca, desconto, validade, limite, cidades |
| Cupom | Oferta, colaborador, código, geração e uso |
| Registro de auditoria | Quem fez o quê e quando |

## Estrutura do harness

| Arquivo ou pasta | Função |
| --- | --- |
| `CLAUDE.md` | Regras permanentes, lidas em toda sessão |
| `docs/especificacao.md` | O que a versão faz e o que não faz |
| `docs/decisoes/` | Uma página por decisão técnica |
| `docs/tarefas.md` | Fila de tarefas com critério de aceite |
| `.claude/skills/` | Roteiros repetidos, como cadastrar oferta |
| `.github/workflows/` | Testes obrigatórios antes de aceitar mudança |

### Papéis dos agentes

Um agente constrói e outro, em sessão nova, revisa. Quem escreveu o código não aprova o próprio trabalho.

| Papel | Faz | Não pode |
| --- | --- | --- |
| Analista | Especificação e critérios de aceite | Escrever código |
| Construtor | Uma tarefa por vez, com testes | Mudar o escopo ou publicar |
| Revisor | Procurar falhas e vazamento entre empresas | Corrigir em silêncio |

### O que exige aprovação humana

- Publicar para usuários reais.
- Apagar ou alterar dados em produção.
- Enviar mensagem a RH, marca ou colaborador.
- Contratar serviço pago ou instalar dependência nova.
- Mudar o que se coleta de dados pessoais.

## Instruções do repositório

Texto inicial para o arquivo `CLAUDE.md`:

```text
# Vantaê

Clube de descontos e cupons. Marcas publicam ofertas, o RH contrata
e o colaborador gera cupons.

## Como trabalhar
- Leia docs/especificacao.md e a tarefa em docs/tarefas.md antes de codar.
- Faça uma tarefa por vez, em um branch próprio, com pull request pequeno.
- Escreva primeiro o teste do critério de aceite.
- Se faltar uma regra de negócio, pergunte. Não invente.
- Textos de tela em português do Brasil. Valores em centavos, inteiros.
- Datas gravadas em UTC e exibidas no horário de São Paulo.

## Regras que nunca mudam
- Toda consulta filtra pela empresa do usuário. Há teste que prova isso.
- O RH vê só números agregados, com no mínimo 10 pessoas por grupo.
- CPF nunca aparece em log, URL, mensagem de erro ou dado de teste.
- Colaborador desligado perde o acesso na mesma hora.
- Um cupom não pode ser usado duas vezes, mesmo com cliques simultâneos.
- Nenhum segredo no repositório.

## Peça aprovação antes de
- Publicar em produção ou alterar dados reais.
- Instalar dependência nova ou contratar serviço.
- Coletar um dado pessoal novo.

## Pronto significa
- Testes, tipos e lint passando.
- Tela conferida em 390 px de largura.
- Resumo do que mudou, do que foi testado e do que ficou de fora.
```

## Prompts das primeiras tarefas

Use um por sessão, nesta ordem.

### 1. Especificação

```text
Atue como analista de produto. Leia CLAUDE.md e o plano de negócios.
Escreva docs/especificacao.md para a primeira versão, com as áreas do
colaborador, do RH e da administração.
Para cada função: quem usa, passo a passo, erros possíveis e critério de
aceite que um teste consiga verificar.
Inclua uma seção "Fora desta versão" com bonificação em pontos, app nas
lojas e portal da marca.
Não escreva código. Termine com no máximo 5 perguntas que mudam o escopo.
```

### 2. Base do projeto

```text
Crie a base com Next.js, TypeScript e Postgres, conforme a especificação.
Inclua: tabelas iniciais, dados fictícios de 2 empresas e 3 marcas
inventadas, testes e verificação automática em cada pull request.
Aceite: o teste em que uma pessoa da empresa A tenta ler dados da empresa
B recebe recusa.
Não crie telas além da página inicial.
```

### 3. Lista de colaboradores do RH

```text
Implemente a importação de colaboradores por planilha CSV na área do RH.
Aceite:
- mostra uma prévia com linhas válidas e com erro antes de gravar;
- enviar o mesmo arquivo duas vezes não duplica ninguém;
- quem sai da lista só é bloqueado após confirmação do RH;
- 5.000 linhas são processadas sem travar a tela.
```

### 4. Cupom

```text
Implemente a geração e o uso de cupom.
Aceite:
- respeita validade, cidade e limite por pessoa;
- dois cliques simultâneos geram um só cupom;
- cupom usado, vencido ou de pessoa desligada é recusado com motivo claro;
- cada geração e uso fica no registro de auditoria.
Escreva antes os testes de simultaneidade e mostre que falham.
```

### 5. Revisão independente

```text
Atue como revisor. Você não escreveu este código.
Compare a mudança com CLAUDE.md e com o critério de aceite da tarefa.
Procure, nesta ordem: vazamento de dados entre empresas, CPF exposto,
uso duplo de cupom, regra de negócio inventada e teste que não testa nada.
Para cada falha, dê arquivo, linha e um caso que a reproduza.
Se não encontrar falhas, diga o que você verificou. Não altere o código.
```

## Como medir se o harness funciona

| Medida | Meta | Se falhar |
| --- | --- | --- |
| Tarefas aceitas na primeira revisão | 70% | Melhorar critérios de aceite |
| Falhas que chegam ao teste com pessoas | Até 1 por semana | Criar teste para cada uma |
| Regra repetida em conversa | Zero | Gravar a regra no `CLAUDE.md` |

As metas são propostas iniciais; ajuste após as dez primeiras tarefas.
