# Entrada com CPF ou matrícula e senha

Situação: aceita, 28/12/2026

## Contexto

A produção começa sem domínio próprio, e sem domínio não há envio de e-mail a terceiros. O código por e-mail (decisão 0005) deixa de servir. O dono do produto pediu a entrada por matrícula ou CPF, com o CPF livre para criar perfis de teste.

## Decisão

- **CPF ou matrícula, mais senha.** Só o número não basta: quem soubesse o CPF de outra pessoa entraria na conta dela. RH e Parceiro usam o CNPJ; o e-mail também serve.
- **A pessoa cria a própria senha** no convite da empresa. RH, Parceiro e equipe recebem um link do Admin, que vale uma vez e vence em 7 dias.
- **Esqueceu a senha:** o RH refaz a entrada do funcionário; o Admin cria um link novo para os demais. Trocar a senha encerra as sessões abertas.
- **A senha é guardada com scrypt**, com sal próprio, e nunca aparece em registro. Tentativas erradas bloqueiam a conta por um tempo.
- **CPF é qualquer sequência de até 11 números**, completada com zeros à esquerda. Ele continua guardado só como resumo com chave.
- **A matrícula é opcional** e única dentro da empresa. Se o mesmo número existir em duas empresas, a senha define a conta.
- `ENTRADA_POR_SENHA=1` liga esta entrada. Sem ela, o código por e-mail continua valendo.

## Consequências

- O site não percebe mais um CPF digitado errado. Antes de receber pessoas reais, vale voltar a conferir os dígitos.
- A troca do próprio e-mail fica desligada, porque dependia de códigos enviados.
