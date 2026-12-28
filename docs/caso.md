# Vantaê: o caso

Clube de descontos para empresas. As marcas publicam promoções, o RH cadastra os funcionários e cada funcionário gera cupons no celular.

[Ver a demonstração](https://vantae-demo.vercel.app), com dados fictícios e entrada sem senha.

## O problema

O benefício de descontos costuma falhar em três pontos:

- **Para o funcionário**, é difícil saber o que vale e onde usar.
- **Para o RH**, falta mostrar se o benefício é usado, sem invadir a vida de ninguém.
- **Para a loja**, é preciso aceitar o cupom na hora e uma vez só.

Estes pontos são hipóteses do projeto. Ainda não foram confirmados em entrevistas.

## Como foi feito

Kenai dirigiu o produto: definiu os três perfis, a identidade visual e as regras em aberto, e aprovou a entrada de cada mudança. O Claude, uma inteligência artificial, planejou, escreveu e testou o código sob essa direção.

O trabalho foi dividido em histórias com critério de aceite, em [cinco sprints](canvas-mvp-backlog.md). O plano previa uma equipe trabalhando de janeiro a março de 2027. Com a IA escrevendo o código, a construção começou em 25 de dezembro de 2026 e cada história virou um pull request pequeno, com testes do critério de aceite.

## Decisões que mais pesaram

| Decisão | Por quê | O que custou |
| --- | --- | --- |
| O banco separa as empresas, não só o código | Um erro em uma tela não mostra dados de outra empresa | Toda consulta precisa informar quem pede |
| O RH só vê grupos de 10 pessoas ou mais | Ninguém descobre onde um colega comprou | Empresa pequena vê menos detalhes |
| O uso do cupom é decidido em uma única operação no banco | Dois cliques ao mesmo tempo não usam o cupom duas vezes | A regra fica no banco, mais difícil de mudar |
| O CPF não é guardado, só um código derivado dele | Reconhece a pessoa na planilha sem guardar o número | Se a chave se perder, é preciso importar tudo de novo |
| O assistente de IA só consulta | Uma pergunta mal interpretada não altera nada | Gerar cupom continua sendo feito no site |

Os detalhes estão em [docs/decisoes](decisoes).

## O que deu errado e o que mudou

- **O RH podia ver as compras de uma pessoa.** Bastava trocar o e-mail dela e entrar na conta. A revisão de quem escreveu o código não viu a falha; uma revisão independente viu. Agora a troca só vale depois que a própria pessoa confirma. Lição: quem constrói não deve ser o único a revisar.
- **O perfil da marca entrou no meio do caminho.** O plano inicial tratava a marca só como cadastro. Quando ficou claro que ela teria acesso próprio, o escopo subiu de 87 para 94 pontos e a Sprint 3 de 16 para 23.
- **A demonstração parou de aceitar entradas** quando o banco foi recriado, porque conexões antigas continuavam abertas. A recriação passou a preservar os acessos.

## Resultado

- As histórias do MVP estão no ar na demonstração, do cadastro da empresa ao cupom aceito no caixa.
- Testes automáticos conferem cada mudança antes de ela entrar.
- **Teste com 5 pessoas:** ainda não foi feito. A meta é que 4 gerem um cupom sem ajuda. O [roteiro](roteiro-de-teste.md) está pronto.

## Limites

- Não há empresa, marca nem funcionário real usando o Vantaê. Os números da demonstração são inventados.
- Os e-mails ainda não são enviados. O envio está pronto no código; faltam o domínio e a conta no serviço.
- Os termos de uso precisam de revisão jurídica.
- O valor economizado é informado pela loja e não é conferido com a nota.
- Antes do uso real, faltam os itens da [revisão de segurança](revisao-de-seguranca-e-acessibilidade.md).
