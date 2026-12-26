# Isolamento por empresa no banco

Situação: proposta, 25/12/2026

## Contexto

Mostrar dados de uma empresa a outra é a falha mais grave possível. Um filtro esquecido no código bastaria.

## Decisão

O Postgres aplica segurança por linha (RLS). A aplicação usa papéis de conexão sem poder de ignorá-la e informa empresa, papel e pessoa em cada transação. Sem contexto, nenhuma linha aparece. O RH não lê cupons: lê `relatorio_mensal` e `adesao_mensal`, que recusam grupo com menos de 10 pessoas.

## Alternativas

- **Filtro só no código:** depende de ninguém esquecer.
- **Um banco por empresa:** isolamento maior, mas cada mudança de esquema se repete por cliente.

## Consequências

No Neon, papéis criados pelo painel [herdam o poder de ignorar RLS](https://neon.com/docs/manage/roles/). Os três papéis precisam ser criados por SQL, como em `banco/esquema.sql`. Toda consulta precisa rodar em transação.

A adesão some quando menos de 10 pessoas ativaram a conta ou quando faltam menos de 10, porque a diferença também identifica um grupo pequeno. Escolha de Kenai em 26/12/2026.

Grupos pequenos do relatório são somados em "demais". Se "demais" tiver menos de 10 pessoas, incorpora o menor grupo visível. Se a empresa inteira tiver menos de 10 pessoas com uso no mês, não há relatório.
