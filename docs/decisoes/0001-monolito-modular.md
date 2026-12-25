# Uma aplicação só, dividida em módulos

Situação: proposta, 25/12/2026

## Contexto

O MVP precisa ficar pronto com equipe pequena e ainda não há volume que justifique separar serviços.

## Decisão

Site, regras de negócio e servidor MCP ficam em uma aplicação Next.js com TypeScript, na Vercel. As regras ficam em módulos próprios (acesso, empresas, ofertas, cupons, relatórios, auditoria) e não dependem de tela nem de MCP.

## Alternativas

- **Microsserviços:** mais isolamento, porém mais infraestrutura e falhas de rede sem ganho agora.
- **Servidor MCP separado:** duplicaria regras de acesso, o ponto mais sensível do sistema.

## Consequências

Uma publicação com defeito afeta tudo. Rever se um módulo precisar escalar ou publicar em ritmo próprio.
