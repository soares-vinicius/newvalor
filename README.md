# Nexo

Clube de descontos e cupons que o RH oferece aos colaboradores.

Projeto de portfólio em desenvolvimento e gestão de projetos. Marcas, empresas e pessoas são fictícias.

**Situação:** em construção. A base do projeto existe; as funções do clube entram história por história.

## Rodar o projeto

Você precisa do [Node.js](https://nodejs.org) 22.13 ou mais novo e do [Docker](https://docs.docker.com/get-started/get-docker/).

```bash
git clone https://github.com/soares-vinicius/newvalor.git
cd newvalor
npm ci
cp .env.example .env.local
docker compose up -d --wait
npm run banco:preparar
npm run dev
```

Abra http://localhost:3000 e entre com `ana@aurora.example` (colaboradora), `rh@aurora.example` (RH), `parceiro@cantina.example` (Parceiro) ou `admin@vantae.example` (equipe interna), pessoas fictícias. O código de entrada fica na última linha de `.emails/caixa.jsonl`, porque o envio real só liga com a chave do serviço. Veja a [decisão](docs/decisoes/0009-envio-de-email.md).

Para recomeçar com o banco vazio, rode `docker compose down -v` e repita os três últimos comandos.

## Fechar o mês

O RH só vê meses fechados. Esta rotina fecha o mês anterior; rode todo dia 1º, ou informe o mês. Repetir não muda um mês já fechado.

```bash
npm run relatorio:fechar
npm run relatorio:fechar -- 2026-12
```

## Ligar os sistemas de uma empresa

- **Folha:** o RH cria uma chave em `/rh/folha`, e o sistema da empresa envia a lista em CSV para `/api/folha`. A tela traz o formato e um exemplo.
- **Login da empresa:** a equipe liga em `/admin/empresas`, ao editar a empresa. Serve para Microsoft, Google e outros serviços com OpenID Connect.

Veja a [decisão](docs/decisoes/0013-folha-e-login-da-empresa.md).

## Produção

O site https://vantae-demo.vercel.app roda na Vercel com um banco Neon próprio, em fase de teste: só a equipe usa, com empresas e pessoas fictícias. As variáveis são as do `.env.example`, com `PRODUCAO=1`, `ENTRADA_POR_SENHA=1` e sem `DEMONSTRACAO`.

- **Publicar:** cada merge na `main` aplica as mudanças do banco e publica o site. Os dados ficam. Quem muda `banco/esquema.sql` escreve também um arquivo em [`banco/migracoes`](banco/migracoes/README.md); sem ele, a publicação para.
- **Entrar:** CPF ou matrícula e senha, sem e-mail. RH e Parceiro usam o CNPJ. A pessoa cria a senha pelo convite da empresa; RH, Parceiro e equipe, por um link que o Admin envia.
- **Primeira conta da equipe:** `npm run producao:primeiro-acesso -- pessoa@exemplo.com.br` mostra o link. Exige `BANCO_URL_DONO` e `SITE_URL`.

Veja as decisões sobre a [entrada](docs/decisoes/0016-entrada-com-senha.md) e a [publicação](docs/decisoes/0017-producao.md).

## Demonstração

A demonstração usa outro banco, e cada visita escolhe um perfil fictício, sem código. As variáveis são as do `.env.example`, com `DEMONSTRACAO=1`. A cada publicação, o banco é recriado se o esquema ou os exemplos mudaram. Veja a [decisão](docs/decisoes/0006-demonstracao-publica.md) e as [contas de teste](docs/contas-de-teste.md).

Os dados voltam ao início sozinhos após 24 horas. Para voltar na hora, use a conexão do dono do banco da demonstração. O comando apaga o que as visitas criaram e recusa qualquer outro banco:

```bash
read -rs BANCO_URL_DONO && export BANCO_URL_DONO   # cole a conexão; ela não fica no histórico
npm run demonstracao:restaurar
```

## Testar

Na primeira vez, baixe o navegador dos testes com `npx playwright install chromium`.

| Comando | Confere |
| --- | --- |
| `npm run verificar` | Tudo o que está abaixo, menos o banco |
| `npm run lint` | Padrões do código |
| `npm run tipos` | Tipos do TypeScript |
| `npm test` | Regras, com Vitest |
| `npm run test:tela` | Telas em 390 px, com Playwright; exige o banco preparado e `npm run build` antes |
| `npm run test:banco` | Regras do banco |
| `npm run test:isolamento` | Uma empresa não lê dado de outra, no banco e em toda rota |

Os dois últimos usam o Postgres descartável do `compose.yaml`. Antes, defina:

```bash
export PGHOST=localhost PGPORT=5433 PGUSER=postgres PGPASSWORD=local
export BANCO_URL_TESTE=postgres://postgres:local@localhost:5433/postgres
```

Para ligar um assistente de IA, abra `/assistente` no site. Ele precisa alcançar o endereço pela internet, então use o site publicado.

Rota nova precisa usar `rota()` e ganhar um caso em `testes/banco/isolamento.test.ts`; sem isso, o teste falha.

O GitHub roda todos eles em cada pull request. O nome do produto fica em `src/config/produto.ts`.

## Por onde começar

1. Leia o [escopo do MVP e a gestão ágil](docs/canvas-mvp-backlog.md).
2. Veja as histórias nas issues, organizadas por sprint em milestones.
3. Pegue a próxima história aberta e siga as regras do [CLAUDE.md](CLAUDE.md).

## Documentos

| Documento | Conteúdo |
| --- | --- |
| [O caso](docs/caso.md) | Problema, decisões, resultado e limites, com o [roteiro do teste com 5 pessoas](docs/roteiro-de-teste.md) |
| [Plano de negócios](docs/plano-de-negocios.md) | Mercado, receita, projeção, fases e riscos |
| [Canvas, MVP e backlog](docs/canvas-mvp-backlog.md) | Termo de abertura, escopo, sprints e responsabilidades |
| [UML e arquitetura](docs/arquitetura/README.md) | Diagramas, [servidor MCP](docs/arquitetura/mcp.md), [decisões técnicas](docs/decisoes/) e [esquema do banco](banco/esquema.sql) |
| [Primeiros passos com IA](docs/primeiros-passos-com-ia.md) | Regras e prompts para agentes |
| [Backlog](docs/backlog.csv) | 21 histórias para importar em outra ferramenta |
| [Modelo financeiro](docs/modelo-financeiro.py) | Cálculo dos cenários; rode com `python3` |

## Sprints

| Sprint | Datas em 2027 | Meta |
| --- | --- | --- |
| 1 | 4 a 15 jan | Entrar com segurança, com dados isolados por empresa |
| 2 | 18 a 29 jan | RH libera e bloqueia pessoas |
| 3 | 1 a 12 fev | Pessoa encontra uma oferta |
| 4 | 15 a 26 fev | Cupom gerado e usado na loja |
| 5 | 1 a 12 mar | RH vê o resultado e a demonstração vai ao ar |
