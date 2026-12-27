# O RH vê o perfil que o funcionário preenche

Situação: aceita, 27/12/2026

## Contexto

O RH cadastra os funcionários e precisa validar os dados informados. O perfil nasceu com a regra de que só a própria pessoa via o que escreveu.

## Decisão

O RH da empresa lê todos os dados do perfil: nome, CPF inteiro, telefone, endereço e foto. Só a pessoa muda esses dados.

- **Aceite antes da leitura:** a função `perfis_da_empresa` só devolve o perfil de quem aceitou a versão atual dos termos, que avisa disso. Texto novo pede aceite novo de todos.
- **Conferência:** o RH marca os dados como validados. Se a pessoa muda algo, a marca cai. A validação e a troca do CPF do cadastro ficam na auditoria, sem os números.
- **Uso continua agregado:** cupons, compras e economia seguem invisíveis para o RH, com grupos de no mínimo 10 pessoas.

## Consequências

- Um perfil preenchido mostra ao RH que aquela pessoa ativou a conta. Os termos dizem isso. Perfil vazio, não aceito e nunca aberto aparecem iguais.
- Os termos ainda não passaram por revisão jurídica.
- Na demonstração, cada entrada como RH devolve os funcionários ao perfil inventado, para uma visita não ler o que outra digitou.
