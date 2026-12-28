# Marca Nexo

Situação: aceita, 28/12/2026

## Contexto

Kenai trouxe o manual da marca Nexo. O produto deixa de se chamar Vantaê e troca o azul-escuro e dourado pela paleta do manual.

## Decisão

- **Nome e slogan** ficam em `src/config/produto.ts`. "A Nexo", no feminino, como no manual.
- **Cores** ficam em `src/app/globals.css`, com o uso de cada uma no comentário.
- **O verde `#00C896` leva texto azul, nunca branco.** Branco sobre ele tem contraste de cerca de 2 para 1, e a leitura exige 4,5. Pelo mesmo motivo, texto verde sobre fundo claro usa um tom mais escuro. `contraste.test.ts` confere os pares.
- **Fontes:** Plus Jakarta Sans nos títulos, Inter no texto e Space Grotesk em números e códigos. São baixadas na publicação e servidas pelo próprio site.
- **O símbolo** é o arquivo enviado por Kenai em 28/12/2026, em `public/marca`. Sobre o azul, a fita azul fica branca, porque sumiria no fundo.
- **Menu do funcionário:** Início, Explorar, Carteira e Perfil, como no manual. Favoritos fica no topo da tela, e o assistente de IA, no Perfil. O Início fica em `/inicio`, e o Explorar continua em `/clube`, para os endereços antigos valerem.
- **Categorias:** entra Viagens. Varejo continua dividido em Mercado, Moda e Casa, que ajudam mais na busca.
- **Sem números de vitrine.** O manual sugere "+450 empresas" e "94% de satisfação" na página inicial. Não há cliente real, então eles ficam fora.

## O que ainda usa o nome antigo

O endereço do site, os papéis do banco (`vantae_*`), o pacote e o e-mail fictício `admin@vantae.example`. Trocar os papéis exige recriar o banco e mudar as variáveis da Vercel.

## Fora desta mudança

- Formulário para pedir demonstração: coleta dado pessoal novo.
- Entrada por código da empresa ou SSO, segmentação e relatório de conversões da marca.
- Marcas mais usadas no painel do RH: exige agrupar por marca sem expor grupos com menos de 10 pessoas.
