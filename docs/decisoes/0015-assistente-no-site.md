# Assistente dentro do site

Situação: proposta, 28/12/2026

## Contexto

O funcionário quer perguntar "O que vale perto de mim por até R$ 50?" sem montar filtros. Um modelo de IA cobra por pergunta, e o site de demonstração é público e entra sem senha: qualquer visita geraria gasto. Além disso, nenhuma promoção dizia quanto a pessoa paga.

## Decisão

- **Leitura por regras, no próprio site** (`src/pergunta/interpretar.ts`): reconhece preço, lugar, categoria, loja, ordem e palavras da busca. Não tem custo nem chave, e a pergunta não vai para outra empresa.
- **As mesmas consultas do site:** a resposta vem de `buscarOfertas`, da economia e dos cupons da própria pessoa. Não gera cupom e não altera nada.
- **A tela mostra o que entendeu**, para a pessoa perceber uma leitura errada.
- **"A partir de quanto a pessoa paga":** campo opcional da promoção, já com a vantagem. "Até R$ 50" só mostra quem informa o preço e diz quantas ficaram de fora por não informar.
- **"Perto de mim"** funciona como o filtro do Explorar: a posição é comparada no aparelho, e só os nomes das cidades próximas são enviados.
- **A pergunta não é guardada** nem aparece no endereço da página.

## Alternativas

- **Modelo de IA:** entende frases mais livres e perguntas em sequência. Exige conta, chave, limite de gasto por pessoa e aviso nos termos. Pode entrar depois no lugar de `interpretar`, sem mudar o resto.

## Consequências

- Palavra fora do vocabulário vira busca comum. Cada pergunta é lida sozinha: "e em Santos?" não continua a anterior.
- As promoções antigas ficam sem preço até o Parceiro informar.
