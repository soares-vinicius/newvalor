# Nexo

Clube de descontos e cupons. Marcas publicam ofertas, o RH contrata
e o colaborador gera cupons.

## Como trabalhar
- Leia docs/canvas-mvp-backlog.md e a issue da história antes de codar.
- Se docs/especificacao.md existir, ela detalha o comportamento esperado.
- Faça uma tarefa por vez, em um branch próprio, com pull request pequeno.
- Escreva primeiro o teste do critério de aceite.
- Se faltar uma regra de negócio, pergunte. Não invente.
- Textos de tela em português do Brasil. Valores em centavos, inteiros.
- Mudou `banco/esquema.sql`? Escreva também a migração em `banco/migracoes`.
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
