# Revisão de segurança e acessibilidade

Data: 26/12/2026. Feita por quem escreveu o código (Claude), então **não é a revisão independente** que a VT-20 pede. Falta uma pessoa, ou um agente em sessão nova, conferir.

## Resultado

Nenhuma falha alta encontrada.

| O que foi conferido | Resultado |
| --- | --- |
| Dependências | `npm audit` sem vulnerabilidades conhecidas |
| Acesso | Toda página, ação e rota restrita confere sessão e papel antes de ler dados |
| Isolamento | Empresa e marca vêm da sessão, e o banco filtra por RLS |
| Entrada | Código guardado como HMAC, 5 tentativas, resposta igual para e-mail inexistente; cookie `HttpOnly`, `Secure` e `SameSite=Lax` no site |
| Cupom | Uso único decidido por um só `UPDATE` no banco |
| Assistente de IA | Só leitura; papel relido no banco a cada chamada; a biblioteca só busca documentos em endereços públicos |
| CPF | Só como HMAC com chave fora do banco; não aparece em URL nem em log |
| Telas | 26 telas e estados em 390 px com o axe-core 4 (WCAG 2.2 AA) e percorridos com Tab |

## Corrigido nesta revisão

- O campo de data não mostrava o contorno de foco.
- A faixa da demonstração não era anunciada como uma área da página por leitores de tela.
- Faltavam as proteções `nosniff`, `base-uri` e `object-src`, e o servidor anunciava a tecnologia usada.

## Resolver antes do uso real

| Ponto | Gravidade | O que fazer |
| --- | --- | --- |
| Não há limite de pedidos por origem. Dá para pedir códigos para muitos e-mails, ou bloquear a entrada de alguém por 15 minutos errando de propósito | Média | Limitar por origem na hospedagem |
| O painel mostra "118 de 120 ativaram". A diferença revela um grupo de 2, abaixo do mínimo de 10, embora sem dizer quem são | Média | Decidir se o painel esconde a adesão quando faltam menos de 10 pessoas |
| Os scripts da página não são restritos por CSP | Baixa | Adotar CSP com nonce |
| A pessoa não vê nem desliga os assistentes autorizados; o acesso acaba em 1 hora | Baixa | Criar a tela |
| O texto dos termos não passou por revisão jurídica | Fora do código | Revisar com advogado |

## O que esta revisão não cobre

Teste de invasão, leitor de tela com pessoas reais, zoom de 400% e a configuração das contas da Vercel e do Neon.
