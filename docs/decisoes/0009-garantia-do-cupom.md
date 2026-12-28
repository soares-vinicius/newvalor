# Garantia do cupom

Situação: proposta, 28/12/2026

## Contexto

A queixa mais comum nos clubes de desconto é o cupom que a loja não conhece ou recusa. O Vantaê quer competir por confiança: a promoção que falha precisa sair do ar, e a pessoa precisa saber as regras antes de ativar.

## Decisão

- **"Funcionou na loja?"** aparece em Meus cupons, enquanto o cupom vale e até 7 dias depois. A pessoa pode mudar a resposta até a equipe conferir.
- **Duas recusas, de pessoas diferentes, em sete dias, tiram a promoção do ar.** A conta trava a promoção, para recusas simultâneas não se perderem. Recusa de cupom que a loja aceitou depois não conta.
- **Fora do ar não é pausa:** fica em `suspensa_em`, que o Parceiro não altera. Só a equipe traz a promoção de volta, em `conferir_oferta`. O cupom já gerado continua valendo, com um aviso.
- **Outro cupom, uma vez por promoção,** para quem teve a recusa, depois da conferência. Não gasta outra unidade do total, porque o recusado já gastou, e respeita o limite por pessoa.
- **Selo "Conferida em":** a data mais recente entre a conferência da equipe, um cupom aceito no caixa e um "funcionou". Aprovar a promoção não conta, porque ninguém falou com a loja. Uma edição aprovada recomeça o selo.
- **"Não vale para" e um exemplo em reais** ficam junto do botão de ativar.

## Privacidade

- A equipe vê quantas pessoas avisaram, em quais lojas e quando. Nenhum papel lê os avisos dos outros, e o RH não vê nada disso.
- A tela não diz de onde veio a data do selo, para ela não revelar o uso de uma pessoa.
- A resposta é um dado novo: os termos mudaram, e todos aceitam de novo.

## Consequências

- Não há prova da recusa. Duas pessoas de má-fé tiram uma promoção do ar até a equipe conferir.
- Ninguém é avisado fora do site: a equipe precisa abrir "Promoções", e o Parceiro vê o motivo na lista dele.
