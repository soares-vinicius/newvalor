# Revisão de segurança e acessibilidade

Data: 26/12/2026. Foram duas passadas: uma de quem escreveu o código (Claude) e uma independente, feita por outro agente (também Claude) em sessão nova e só em ambiente local. Nenhuma pessoa revisou ainda.

## Resultado

A revisão independente encontrou uma falha alta, que a primeira não viu. Ela foi corrigida, e nenhuma falha alta conhecida ficou aberta. Não foi encontrado vazamento entre empresas.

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
- **Alta:** o RH podia trocar o e-mail de um funcionário por outro, entrar na conta e ver onde a pessoa comprou. Agora o RH só pede a troca, na tela ou na planilha. Ela vale depois que a pessoa entra com o e-mail atual e confirma.
- **Média:** o foco do teclado se perdia depois de aprovar ou cancelar uma promoção, trocar o código da loja, pausar e validar um cupom.
- Sair do Vantaê não cortava o acesso do assistente de IA, que durava até 1 hora.
- A tela de autorização mostrava o destino antes de conferir se o endereço era autêntico.
- O banco deixava o Parceiro mudar as lojas de uma promoção já aprovada, embora a tela não oferecesse isso.
- Um caractere inválido em buscas e endereços causava erro 500.
- Em tela de 320 px, a página inteira do painel rolava de lado.
- Faltavam as proteções `nosniff`, `base-uri` e `object-src`, e o servidor anunciava a tecnologia usada.

## Resolver antes do uso real

| Ponto | Gravidade | O que fazer |
| --- | --- | --- |
| Não há limite de pedidos por origem. Dá para pedir códigos para muitos e-mails, ou bloquear a entrada de alguém por 15 minutos errando de propósito | Média | Limitar por origem na hospedagem |
| O painel mostra "118 de 120 ativaram". A diferença revela um grupo de 2, abaixo do mínimo de 10, embora sem dizer quem são | Média | Decidir se o painel esconde a adesão quando faltam menos de 10 pessoas |
| Quem perdeu o e-mail atual, ou foi cadastrado com o e-mail errado, não consegue confirmar a troca | Média | Decidir como confirmar a identidade da pessoa nesse caso |
| Os scripts da página não são restritos por CSP | Baixa | Adotar CSP com nonce |
| A pessoa não vê nem desliga os assistentes autorizados; o acesso acaba em 1 hora | Baixa | Criar a tela |
| O texto dos termos não passou por revisão jurídica | Fora do código | Revisar com advogado |

## O que esta revisão não cobre

Teste de invasão, leitor de tela com pessoas reais, zoom de 400% em todas as telas e a configuração das contas da Vercel e do Neon.
