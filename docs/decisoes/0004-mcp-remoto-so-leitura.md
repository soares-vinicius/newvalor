# Servidor MCP remoto e só de leitura

Situação: proposta, 25/12/2026

## Contexto

Assistentes de IA podem errar a ferramenta ou seguir texto malicioso. O dano possível precisa ser pequeno.

## Decisão

O servidor MCP atende por HTTP, sem sessão, com duas ferramentas de leitura. Empresa e papel vêm do token. Gerar cupom, desligar pessoa e publicar oferta continuam só no site.

## Alternativas

- **MCP local (stdio):** exigiria instalar algo no computador do RH.
- **Ferramentas de escrita no MVP:** mais atraentes na demonstração, com risco sem validação de uso.

## Consequências

Rever a leitura apenas depois do piloto. Gerar cupom seria a primeira candidata, com confirmação da pessoa.
