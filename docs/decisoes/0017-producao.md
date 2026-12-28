# Produção no lugar da demonstração

Situação: aceita, 28/12/2026

## Contexto

O endereço público mostrava uma demonstração: entrada sem senha e dados que voltavam ao início a cada dia. O dono do produto pediu o modo de produção no mesmo endereço, usado por enquanto só pela equipe de desenvolvimento.

## Decisão

- **Banco novo e separado.** Ele começa vazio e nunca é recriado. O banco da demonstração continua guardado, sem site ligado a ele.
- **Migrações em arquivos**, aplicadas na publicação, em uma transação. Se falham, a publicação para e a versão anterior continua no ar.
- **`PRODUCAO=1`** liga as migrações. Junto com `DEMONSTRACAO=1`, a publicação é recusada.
- **Buscadores não indexam o site** durante o teste.

## Antes de receber empresas reais

- Revisão dos termos por advogado, com prazo de guarda e contato do encarregado.
- Plano pago da Vercel, porque o gratuito não permite uso comercial, e cópia do banco por mais tempo que as 6 horas do plano gratuito do Neon.
- Domínio próprio e envio de e-mail.
- Fechamento do mês agendado.
