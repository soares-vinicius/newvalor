# Demonstração pública com entrada por perfil

Situação: aceita, 26/12/2026. Na produção, vale a [decisão 0017](0017-producao.md).

## Contexto

Quem visita o portfólio precisa ver os quatro perfis sem cadastro, e ainda não há serviço de e-mail para enviar o código. O endereço é público.

## Decisão

O site roda na Vercel, com um banco Neon só para ele. Com `DEMONSTRACAO=1`, a tela de entrada troca o código por contas fictícias, listadas em `src/config/demonstracao.ts`. Quatro aparecem direto; as outras servem para testar situações específicas e estão em [contas de teste](../contas-de-teste.md).

- **Duas travas:** a entrada sem código exige a variável e a função `recomecar_demonstracao`, que só existe no banco criado por `banco/demonstracao.mjs`.
- **Dados de volta ao início:** acontece na primeira entrada depois de 24 horas, ou quando uma visita tira o acesso da conta escolhida. `npm run demonstracao:restaurar` faz o mesmo na hora.
- **Esquema em dia:** ainda não há migrações. A cada publicação, `banco/demonstracao.mjs` recria o banco se o esquema ou os exemplos mudaram. Ele recusa um banco com tabelas que não criou.

## Consequências

- Todas as visitas usam as mesmas contas e veem o que as outras fizeram.
- O site da demonstração guarda a conexão do dono do banco, usada na publicação. Isso só é aceitável porque os dados são fictícios; o ambiente real precisa de migrações e de um banco separado.
- Os convites não saem. O código recusa qualquer envio com `DEMONSTRACAO=1`, mesmo com a chave do serviço: o site é aberto, e uma visita poderia mandar mensagens para qualquer endereço. Uma faixa no topo avisa e pede para não digitar dado real.
