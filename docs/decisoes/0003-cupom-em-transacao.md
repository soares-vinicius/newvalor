# Regras do cupom em uma transação do banco

Situação: proposta, 25/12/2026

## Contexto

Dois cliques ou dois caixas podem agir no mesmo instante. Conferir e depois gravar, em passos separados, abre espaço para cupom duplicado.

## Decisão

`gerar_cupom` trava a oferta e a pessoa antes de criar. Um índice único impede dois cupons em aberto da mesma oferta para a mesma pessoa. `usar_cupom` confere e grava em um só comando. Desligar a pessoa cancela os cupons em aberto na mesma transação.

## Alternativas

- **Trava em Redis:** mais uma peça para operar e para falhar.
- **Fila de pedidos:** o atendente esperaria a resposta no caixa.

## Consequências

Pedidos da mesma oferta passam um por vez. Em uma oferta muito disputada, isso vira fila; medir antes de campanhas grandes. O valor da compra é digitado pelo atendente, então a economia é declarada, não conferida com a nota.
