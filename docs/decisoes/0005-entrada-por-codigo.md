# Entrada por código e autorização na própria aplicação

Situação: aceita, 25/12/2026. Na produção, vale a [decisão 0016](0016-entrada-com-senha.md).

## Contexto

O colaborador usa pouco o sistema e esquece senha. O MCP exige um servidor de autorização OAuth 2.1.

## Decisão

A pessoa entra com código enviado por e-mail, válido por 10 minutos e com no máximo 5 tentativas. A mesma conta autoriza o assistente de IA. A biblioteca é a Better Auth, que tem módulos para [MCP e identificação de clientes por documento](https://better-auth.com/docs/plugins/cimd).

## Alternativas

- **Senha:** mais suporte e mais risco de vazamento.
- **Serviço externo de login:** menos código, mas custo por usuário e mais um operador de dados pessoais.

## Consequências

A combinação de código por e-mail e autorização do MCP foi testada com a Better Auth 1.7.32 e Postgres: consentimento, PKCE, token restrito ao endereço do MCP e recusa de código repetido funcionaram. Ela entrou no projeto na VT-18, em `src/assistente/`.

A contagem de erros da biblioteca recomeça quando a pessoa pede outro código. Por isso, o bloqueio de 15 minutos é nosso, em `reservar_tentativa`. As rotas de entrada da biblioteca não ficam expostas, para que ninguém contorne o bloqueio; `src/app/api/auth` abre só os três endereços que o assistente usa.

O assistente se identifica por um documento publicado no próprio site; não há cadastro aberto. O acesso vale 1 hora e não se renova sozinho, porque ainda não existe tela para a pessoa desligar um assistente.
