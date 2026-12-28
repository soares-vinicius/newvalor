# Cashback simulado

Situação: proposta, 28/12/2026

## Contexto

Concorrentes oferecem cashback. Kenai pediu a melhoria, mas ainda não definiu quem paga, como a pessoa recebe nem que serviço faria o pagamento. Dinheiro de verdade também traz regra tributária e atendimento de saldo parado.

## Decisão

- **É uma simulação, e a tela sempre diz isso.** O saldo é fictício, e o resgate só o zera. Não há Pix, conta nem dado bancário.
- **Mais um tipo de oferta:** o Parceiro escolhe uma porcentagem. A pessoa paga o valor inteiro no caixa e junta a porcentagem no saldo. Fração de centavo não entra.
- **Só com o cupom do clube.** Com o código da própria marca, ninguém informa o valor da compra.
- **Só na demonstração.** Sem `DEMONSTRACAO=1`, o tipo não aparece no formulário, e o servidor recusa.
- **O saldo não é guardado à parte:** é a soma dos cupons usados e ainda não resgatados. O resgate leva tudo, em uma única operação no banco, então dois toques não resgatam duas vezes.
- **Não soma na economia.** A pessoa pagou o preço cheio. O RH vê o cupom usado nos totais do grupo e não vê saldo nem resgate.

## Regras escolhidas sem Kenai, fáceis de trocar

O resgate é do saldo inteiro, sem valor mínimo, prazo de espera ou vencimento. Quem sai da empresa deixa de ver o saldo. Em tese, a marca pagaria o cashback, mas nada é cobrado dela.

## Antes de usar dinheiro real

Definir quem paga e quando, como a pessoa recebe, o que acontece com compra devolvida e com o saldo de quem sai da empresa. Depois, consultar advogado e contador e contratar o pagamento.

## Consequências

- O saldo guardado é um dado novo: os termos mudaram, e todos aceitam de novo.
- O valor vem da compra digitada no caixa e não é conferido com a nota. Com dinheiro real, isso abriria espaço para fraude.
