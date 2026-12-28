# Envio de e-mail pelo Resend

Situação: proposta, 28/12/2026. O código está pronto e desligado; a conta e o domínio dependem de Kenai.

## Contexto

O código de entrada, os convites e os avisos de troca de e-mail precisam chegar a pessoas reais. Hoje eles vão para uma pasta local.

## Decisão

Com `RESEND_CHAVE` e `EMAIL_REMETENTE`, `src/email/enviar.ts` chama a [API do Resend](https://resend.com/docs/api-reference/emails/send-email) direto, sem pacote novo.

- **Demonstração:** nunca envia, mesmo com a chave.
- **Falha passageira:** até três tentativas, com a mesma [chave de repetição](https://resend.com/docs/dashboard/emails/idempotency-keys), para a pessoa não receber duas vezes.
- **Recusa definitiva:** não insiste. A tela oferece reenviar o convite.
- **Registro:** só a situação e o código do erro, nunca o endereço nem o texto.

## Alternativas

- **SMTP:** serve para qualquer serviço, mas pede um pacote novo e não evita mensagem repetida.
- **Gmail pessoal:** não serve para mensagens do produto.

## Para ligar

1. Registrar o domínio.
2. Criar a conta no Resend e adicionar o domínio, na região de São Paulo se estiver disponível.
3. Copiar os registros DNS que o Resend mostrar e esperar a verificação.
4. Deixar desligado o rastreio de abertura e de cliques.
5. Criar uma chave que só envia, limitada ao domínio.
6. Criar o ambiente real, separado da demonstração, e cadastrar nele as duas variáveis.
7. Pedir um código para um e-mail próprio e conferir se ele chega fora do spam.

## Consequências

- O plano gratuito envia [100 mensagens por dia e 3.000 por mês](https://resend.com/pricing), consultado em 28/12/2026. Ao passar do limite, os códigos param de sair e ninguém novo entra. Uma empresa de 200 pessoas pode passar disso no dia do convite.
- O Resend guarda endereço e texto das mensagens por 30 dias, inclusive o código de entrada, que vence em 10 minutos. Ele passa a tratar dados pessoais por nós: os termos precisam citar isso antes de ligar.
