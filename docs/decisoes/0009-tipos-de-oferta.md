# Tipos de oferta e pedidos de loja

Situação: proposta, 28/12/2026

## Contexto

Só cabia desconto em porcentagem. Marcas também oferecem valor fixo, "leve 2, pague 1", brinde, frete grátis e serviços só para quem é do clube. E o funcionário não tinha como dizer que loja faltava.

## Decisão

- **Uma coluna `tipo`:** cada tipo preenche só as suas colunas, em `oferta` e em `cupom`, e o banco recusa a mistura. O cupom guarda tudo de quando foi gerado, então mudar a promoção, até de tipo, não muda o que já foi prometido.
- **Economia só do que se calcula:** porcentagem e valor fixo somam em reais. Os outros tipos contam como cupom usado, sem valor (`economia_centavos` vazio). É uma regra provisória, que Kenai ainda pode trocar. Estimar o preço de um brinde deixaria o número do RH sem como conferir.
- **No caixa:** o valor da compra só é exigido quando o desconto depende dele. Sem o valor, o cupom não é gasto. O desconto em reais nunca passa do valor da compra.
- **"Maior desconto":** só porcentagens se comparam entre si. Vêm primeiro; depois os valores em reais; por fim, os tipos sem número.
- **Pedido de loja:** nome e cidade, no máximo 20 por pessoa. A equipe lê só nome, cidade, data e contagem: a conexão dela não tem permissão para saber quem pediu nem de que empresa. O RH não vê nada. O pedido some quando a pessoa sai da empresa.
- **Sem etapas para a equipe cuidar:** quando a marca ganha uma loja na cidade, o pedido sai da lista sozinho e aparece como "Já está no clube" para quem pediu.

## Consequências

- Os termos dizem que guardamos os pedidos de loja, então todos aceitam a versão nova.
- Trocar a regra da economia depois não recupera o valor dos usos já registrados.
- Nomes muito diferentes para a mesma loja ainda contam separado.
