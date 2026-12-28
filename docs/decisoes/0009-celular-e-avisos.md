# Vantaê na tela inicial, com avisos

Situação: proposta, 28/12/2026

## Contexto

Quem não lembra do clube não economiza. Os concorrentes têm aplicativo, mas também queixas de excesso de avisos. Publicar em loja de aplicativos custa dinheiro e manutenção, e o MVP não precisa disso.

## Decisão

- **O próprio site é instalado** na tela inicial, com `src/app/manifest.ts`. Não guarda páginas para uso sem internet: cupom e promoção precisam estar atualizados.
- **O aviso só chega a quem ligou duas vezes:** o aparelho, em Favoritos, e pelo menos uma loja.
- **No máximo dois avisos por pessoa em sete dias.** O banco conta (`separar_avisos`), então duas aprovações juntas não passam do limite. O que sobra continua no site e entra no próximo aviso.
- **O aviso sai vazio.** Google, Apple e Mozilla só entregam um sinal; `public/sw.js` pergunta ao site o que mostrar. Eles não ficam sabendo de que loja a pessoa gosta, e quem está sem sessão recebe só um texto genérico.
- **Sem dependência nem segredo novo:** a assinatura (VAPID, RFC 8292) usa o `node:crypto`, e a chave sai do `ENTRADA_SEGREDO`.
- **O servidor só chama os serviços de aviso conhecidos.** O endereço vem do navegador da pessoa e poderia apontar para outro lugar.

## Consequências

- Guardamos um dado novo, o endereço do aparelho para avisos. Os termos dizem isso, e todos aceitam de novo. O desligamento apaga.
- O envio acontece quando a equipe aprova uma promoção. Não há tarefa agendada: o que passou do limite espera a próxima aprovação.
- Não há horário de silêncio: aprovar tarde da noite avisa tarde da noite.
- Se o `ENTRADA_SEGREDO` mudar, cada pessoa liga os avisos de novo.
- No iPhone, os avisos exigem o ícone instalado.
- Na demonstração, as visitas dividem a mesma conta, e os avisos se desligam quando os dados voltam ao início, a cada 24 horas.
