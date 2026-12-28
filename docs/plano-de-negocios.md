# Nexo: plano de negócios

25 de dezembro de 2026

## Resumo executivo

A recomendação é aprovar só a primeira fase: três meses e cerca de R$ 180 mil para provar que o RH paga pelo clube, antes de investir na escala.

A Nexo é um clube de bonificação, descontos e cupons, concorrente da New Value. O projeto também serve de portfólio: a demonstração usa dados fictícios, e este plano mostra o que seria preciso para operar de verdade. Marcas oferecem condições especiais, o RH contrata o acesso e o colaborador economiza em compras do dia a dia.

- **Receita:** a assinatura paga pela empresa sustenta o negócio. A comissão das marcas é complemento, porque rende pouco por pessoa.
- **Investimento:** no cenário base, o caixa chega a R$ 2,2 milhões negativos e a operação se paga a partir do mês 28. Com 25% de reserva, a captação seria de R$ 2,8 milhões.
- **Maior risco:** o RH já recebe clubes parecidos sem custo adicional, embutidos no cartão de benefícios. O preço precisa ser testado primeiro.
- **Foco inicial:** empresas de 200 a 2.000 colaboradores em uma única região metropolitana.

### Decisões necessárias

- [ ] O nome Nexo (manual da marca, 28/12/2026) está livre no INPI? Falta a consulta.
- [ ] Quais das empresas citadas já têm conversa aberta, e com quem?
- [ ] Em que cidade fica o piloto?
- [ ] Quem financia a primeira fase e quem se dedica em tempo integral?

## Mercado e concorrência

O mercado é grande, mas já tem líderes. O Brasil tinha [mais de 48 milhões de vínculos formais](https://acritica.net/economia/brasil-921-mil-vagas-formais-primeiro-semestre-2026/) em junho de 2026. A meta base, de 200 mil colaboradores em três anos, equivale a 0,4% desse total.

Há pressão real no bolso: em pesquisa da Pluxee com 1.203 trabalhadores CLT, [62% dizem que o vale-alimentação não dura o mês](https://www.pluxee.com.br/blog/beneficios-corporativos-retrato-trabalhador-2026/). A Pluxee vende benefícios, então o dado pede cautela.

| Concorrente | O que se sabe | O que isso significa |
| --- | --- | --- |
| [New Value](https://www.tupi.fm/brasil/com-crescimento-medio-de-100-ao-ano-e-850-mil-usuarios-diretos-newvalue-oferece-um-clube-completo-de-beneficios/) | Declara 850 mil usuários diretos e 3,8 milhões indiretos | Concorrente direto e principal referência de comparação |
| [Allya](https://www.mobiletime.com.br/noticias/06/07/2021/allya-mira-expansao-de-clientes-e-parcerias-ate-o-final-do-ano/) | Em 2021: 316 mil usuários, mais de 30 mil parceiros, a partir de R$ 18 por funcionário | Rede ampla é difícil de copiar |
| [Clube Flash](https://flashapp.com.br/clube-flash) | Mais de 150 parceiros, sem custo adicional para a empresa | Pressiona o preço para perto de zero |

A Flash também [tem parceria com a New Value](https://faq.flashapp.com.br/kb/guide/pt-BR/como-funciona-a-parceria-flash-e-new-value-sQffb4yjoV/Steps/4600307), ou seja, os dois já se somam.

### Posicionamento proposto

Competir em quantidade de parceiros é perder. A proposta é ser o clube que prova ao RH quanto cada colaborador economizou, com ofertas perto do local de trabalho.

- **Para o RH:** relatório mensal de adesão e economia, implantação em uma semana e nenhum trabalho manual.
- **Para o colaborador:** poucas ofertas, todas válidas, em mercado, refeição, farmácia e casa.
- **Para a marca:** público com emprego confirmado, oferta fechada que não derruba o preço público e medição por cupom.

### Empresas citadas

Elas entram aqui como exemplos, sem supor contrato.

| Empresa | Papel | Leitura |
| --- | --- | --- |
| Carrefour | Marca | Boa primeira integração: já tem [programa de afiliados na Awin](https://ui.awin.com/merchant-profile/17665) |
| Madero e McDonald’s | Marca | Uso frequente; o cupom precisa funcionar no caixa |
| Tok&Stok | Marca | Adiar: a dona está em [recuperação judicial desde junho de 2026](https://www.tjsp.jus.br/Noticias/Noticia?codigoNoticia=114526) |
| Grupag e Quality | RH | Candidatas ao piloto, se o porte couber no foco inicial |
| Itaú e iFood | RH | Deixar para 2028: compra longa e exigente em segurança |

## Produto e modelo de receita

A primeira versão precisa fazer bem uma coisa: o colaborador gerar um cupom que funciona e o RH ver o resultado.

| Público | Primeira versão | Depois do piloto |
| --- | --- | --- |
| Colaborador | Entrar, buscar oferta, gerar cupom, ver economia | App nas lojas, dependentes, favoritos |
| RH | Importar lista, bloquear desligados, relatório mensal | Integração com folha, login corporativo |
| Marca | Cadastro feito pela nossa equipe | Portal próprio e campanhas |
| Bonificação | Fora | Pontos dados pela empresa, após parecer jurídico |

Aqui, bonificação significa pontos que a empresa dá ao colaborador para trocar por ofertas. Ela fica para depois porque traz questões trabalhistas e tributárias que o desconto simples não traz.

### Como o dinheiro entra

| Fonte | Hipótese | Receita por colaborador ao mês |
| --- | --- | --- |
| Assinatura da empresa | R$ 4,00 por colaborador elegível | R$ 4,00 |
| Comissão das marcas | 25% compram, R$ 120 cada, comissão líquida de 1,5% | R$ 0,45 |

A comissão é baixa porque o varejo paga pouco. O Carrefour, por exemplo, publica [2,5% em produtos próprios e 1,15% em alimentos](https://ui.awin.com/merchant-profile/17665). Um clube gratuito, só com comissão, não cobriria a equipe.

## Projeção financeira

Caixa acumulado, em R$ mil, por mês do projeto. Todas as entradas são suposições; o cálculo está em [modelo-financeiro.py](modelo-financeiro.py).

| Cenário | Mês 6 | Mês 12 | Mês 18 | Mês 24 | Mês 27 | Mês 30 | Mês 36 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Conservador | -361 | -900 | -1.557 | -2.261 | -2.631 | -2.868 | -3.324 |
| Base | -452 | -1.061 | -1.656 | -2.091 | -2.220 | -2.081 | -1.482 |
| Otimista | -520 | -1.161 | -1.633 | -1.719 | -1.555 | -990 | 791 |

Caixa acumulado, R\$ milhões, por mês do projeto\
Otimista\
Base\
Conservador

Cenário base, em R$ mil:

|  | Ano 1 | Ano 2 | Ano 3 |
| --- | --- | --- | --- |
| Colaboradores no fim do ano | 15.000 | 80.000 | 200.000 |
| Receita | 256 | 2.681 | 7.743 |
| Custos e tributos | 1.317 | 3.711 | 7.133 |
| Resultado | -1.061 | -1.030 | 610 |

O conservador considera metade dos colaboradores com 80% da equipe e não se paga em três anos. O otimista considera 50% mais colaboradores com 15% mais equipe e se paga no mês 23.

O preço decide o negócio. A R$ 3,00, o caixa negativo sobe para R$ 3,4 milhões e o equilíbrio vai para o mês 36. A R$ 2,00, o cenário base não se paga no período.

## Plano do projeto

| Fase | Período | Entrega | Critério para avançar |
| --- | --- | --- | --- |
| 1. Validação e primeira versão | jan a mar 2027 | 15 conversas com RH, 10 ofertas assinadas, produto mínimo no ar | 3 cartas de intenção, sendo 2 com preço de R$ 3 ou mais |
| 2. Piloto gratuito | abr a jun 2027 | 2 empresas e até 2.000 colaboradores em uma cidade | 40% ativam a conta, 20% usam cupom no mês, 1 empresa vira pagante |
| 3. Primeira receita | jul a dez 2027 | 15 mil colaboradores, contrato padrão, relatório automático | Preço médio de R$ 3,50 ou mais e cancelamento abaixo de 2% ao mês |
| 4. Escala | 2028 e 2029 | Novas cidades, bonificação e grandes contas: 80 mil, depois 200 mil | |

1\. Validação e primeira versão · jan a mar 2027 · 15 conversas com RH, 10 ofertas assinadas, produto mínimo no ar\
3 cartas de intenção, sendo 2 com preço de R\$ 3 ou mais\
2\. Piloto gratuito · abr a jun 2027 · 2 empresas e até 2.000 colaboradores em uma cidade\
40% ativam a conta, 20% usam cupom no mês, 1 empresa vira pagante\
3\. Primeira receita · jul a dez 2027 · 15 mil colaboradores, contrato padrão, relatório automático\
Preço médio de R\$ 3,50 ou mais e cancelamento abaixo de 2% ao mês\
4\. Escala · 2028 e 2029 · Novas cidades, bonificação e grandes contas: 80 mil, depois 200 mil

Se um critério falhar, a fase não avança: muda-se o preço ou o público e testa-se de novo por no máximo 30 dias.

### Entregas da primeira fase

| Frente | Entrega | Prazo | Papel responsável |
| --- | --- | --- | --- |
| Marca | Busca no INPI e decisão sobre o nome | 2ª semana de janeiro | Direção e advogado |
| Vendas | 15 entrevistas com RH, com teste de preço | Fim de janeiro | Comercial |
| Jurídico | Contratos com RH e marca, termos de privacidade | Meio de fevereiro | Advogado |
| Parcerias | 10 ofertas assinadas na cidade do piloto | Fim de fevereiro | Parcerias |
| Produto | Primeira versão testada com 20 pessoas | Meio de março | Produto e engenharia |
| Direção | Reunião de decisão sobre o piloto | Fim de março | Direção |

### Equipe

A primeira fase cabe em quatro papéis: direção comercial, parcerias, produto e engenharia, com advogado e contador por demanda. Atendimento e um segundo vendedor entram no piloto.

### Orçamento de equipe e custos fixos

| Período | R$ mil por mês |
| --- | --- |
| Meses 1 a 3 | 60 |
| Meses 4 a 6 | 90 |
| Meses 7 a 12 | 130 |
| Ano 2 | 200, depois 270 |
| Ano 3 | 340, depois 420 |

### Rotina de gestão

- **Toda semana, 30 minutos:** entregas, impedimentos e próximos compromissos.
- **Todo mês:** indicadores, caixa e riscos com a direção.
- **No fim de cada fase:** seguir, ajustar ou parar, com registro da decisão.

### Indicadores

| Indicador | Meta no piloto | Por que importa |
| --- | --- | --- |
| Contas ativadas | 40% dos elegíveis | Mostra se a comunicação do RH funciona |
| Uso mensal de cupom | 20% dos elegíveis | Mostra se as ofertas interessam |
| Cupons recusados na loja | Menos de 2% | Um cupom recusado destrói a confiança |
| Economia por usuário ativo | R$ 30 por mês | É o argumento de renovação com o RH |

### Riscos

| Risco | Chance | Impacto | Resposta |
| --- | --- | --- | --- |
| RH não paga, pois já tem clube sem custo | Alta | Alto | Testar preço antes de construir; vender relatório e ofertas locais |
| Nome Nexo já registrado por outra empresa | Média | Alto | Consultar o INPI antes de divulgar |
| Poucas marcas grandes no início | Alta | Médio | Começar por redes de afiliados e comércio local |
| Vazamento de dados de colaboradores | Baixa | Alto | Coletar o mínimo e separar os dados por empresa |
| Cupom não aceito no caixa | Média | Alto | Testar cada oferta na loja e retirar a que falhar |
| Bonificação tratada como salário | Média | Alto | Parecer trabalhista antes de lançar pontos |

### Privacidade e regras trabalhistas

A [LGPD](https://planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm) limita a coleta ao necessário e prevê multa de até 2% do faturamento, com teto de R$ 50 milhões por infração. Três regras desde o início:

1. Receber do RH só o indispensável para confirmar o vínculo. Nada de salário, cargo ou saúde.
2. Mostrar ao RH apenas números agregados, nunca o que cada pessoa comprou.
3. Definir em contrato quem decide sobre os dados e indicar um encarregado.

A CLT trata prêmio como valor ligado a [desempenho superior e fora do salário](https://www.pontotel.com.br/art-457-clt/). Pontos dados a todos, todo mês, podem não se encaixar nisso; o advogado precisa avaliar.

## Suposições e limites

Nenhum número da projeção vem de uma operação real. Estes são os que mais mudam o resultado, na ordem em que devem ser testados:

1. Preço de R$ 4,00 por colaborador ao mês.
2. Crescimento até 200 mil colaboradores em 36 meses.
3. Equipe e custos fixos de R$ 60 mil a R$ 420 mil por mês.
4. Uso por 25% dos colaboradores, com R$ 120 de compras rastreadas cada.
5. Tributos de 14% e comissão de vendas de 8% sobre a receita, a validar com o contador.
6. Custo de tecnologia e atendimento de R$ 0,50 por colaborador ao mês.

A projeção não inclui inflação, juros nem atraso de pagamento. Os números de usuários da New Value foram declarados por ela à imprensa, e os da Allya são de 2021. Os preços atuais dos concorrentes não são públicos nas páginas consultadas.
