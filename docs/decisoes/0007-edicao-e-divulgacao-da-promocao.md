# Edição e divulgação da promoção

Situação: proposta, 27/12/2026

## Contexto

O Parceiro precisa editar a própria oferta a qualquer momento, com imagem, código promocional, QR code, etiquetas e textos para buscadores. Até aqui, uma promoção aprovada não se editava, porque o desconto do cupom era calculado na hora do uso.

## Decisão

- **Edição em outra linha:** mudar uma promoção aprovada cria uma linha em `oferta` com `edicao_de`. A versão atual continua no ar até a equipe aprovar; aí `aplicar_edicao` copia os dados e mantém o id e a contagem de cupons.
- **O prometido vale:** o cupom guarda o desconto de quando foi gerado, e uma loja retirada (`removida_em`) ainda aceita os cupons de antes.
- **Duas formas de uso:** o cupom do clube, individual, com QR code; ou um código da própria marca, igual para todos. O segundo não passa pelo nosso caixa, então não conta uso nem economia. A forma não muda depois da aprovação.
- **Imagem no banco:** o aparelho corta e reduz para 960 × 600, e o servidor só aceita JPEG de até 300 KB. Uma imagem nunca muda; trocar cria outra, e a que ninguém usa é apagada.
- **Página pública só com a marcação do Parceiro:** quem não entrou lê o banco sem empresa, e a política de `oferta` só mostra as públicas. O código promocional não aparece nela. A demonstração continua fora dos buscadores.
- **QR code sem pacote:** `src/cupons/qr.ts`, conferido com um leitor independente. O código do cupom vai depois do `#`, que o navegador não envia ao servidor.

## Consequências

- A equipe também edita, com o mesmo formulário, e a mudança dela na promoção já aprovada vale na hora. Se houver um pedido do Parceiro esperando, é ele que ela ajusta e aplica.
- A equipe confere toda mudança do Parceiro, e a fila mostra o valor antigo de cada dado alterado.
- Editar a categoria muda também a categoria dos cupons do mês ainda aberto no relatório.
- Com muitas imagens, o banco cresce; um serviço de arquivos pode entrar depois sem mudar as telas.
