# Entrada por código e autorização na própria aplicação

Situação: proposta, 25/12/2026

## Contexto

O colaborador usa pouco o sistema e esquece senha. O MCP exige um servidor de autorização OAuth 2.1.

## Decisão

A pessoa entra com código enviado por e-mail, válido por 10 minutos e com no máximo 5 tentativas. A mesma conta autoriza o assistente de IA. A biblioteca proposta é a Better Auth, que tem módulos para [MCP e identificação de clientes por documento](https://better-auth.com/docs/plugins/cimd).

## Alternativas

- **Senha:** mais suporte e mais risco de vazamento.
- **Serviço externo de login:** menos código, mas custo por usuário e mais um operador de dados pessoais.

## Consequências

A combinação de código por e-mail, MCP e Next.js ainda não foi testada neste projeto. Reservar um dia para o teste antes de assumir o prazo.
