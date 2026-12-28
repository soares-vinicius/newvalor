# Mapa das promoções próximas

Situação: proposta, 28/12/2026

## Contexto

"Próximo a mim" mostrava só a lista. O pedido é ver as promoções em um mapa. A tela promete que a localização fica no aparelho, e a loja informa só a cidade, sem endereço.

## Decisão

- **Mapa desenhado pelo próprio site:** os limites dos municípios (IBGE) ficam em `src/ofertas/malha.json`, e a tela recebe só os que estão em volta das cidades próximas. Google Maps e OpenStreetMap ficaram de fora porque o aparelho pediria imagens da região a outro site, o que revela onde a pessoa está. O primeiro ainda exige conta com cobrança.
- **Um ponto por cidade, com o total de promoções:** sem endereço, um ponto por loja daria uma precisão que não temos. Pontos juntos demais para o dedo viram um só.
- **O "Você" é calculado no aparelho** e fica só na memória da aba.

## Consequências

- Não há ruas, zoom nem rota.
- Para marcar cada loja no lugar certo, o cadastro precisa de endereço, o que muda o esquema do banco.
- Município criado ou alterado depois da malha aparece com o limite antigo; o ponto não depende dela.
