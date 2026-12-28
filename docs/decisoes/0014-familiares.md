# Familiares no clube

Situação: proposta, 28/12/2026

## Contexto

Concorrentes deixam a família do funcionário usar os descontos. Isso traz dados de pessoas que não têm vínculo com a empresa, e o RH não precisa saber quem são.

## Decisão

- **Até 3 adultos por funcionário, sem pedir parentesco:** o número fica em uma constante, `FAMILIARES_POR_PESSOA`. Convites sem resposta também ocupam vaga.
- **Convite individual:** vale por 7 dias e para uma pessoa. O funcionário escreve só um nome para reconhecer o convite e envia o endereço por conta própria.
- **O familiar entra com CPF e e-mail:** o e-mail é provado com um código. O CPF vira um código que impede duas contas de familiar da mesma pessoa na empresa. Ele confirma ter 18 anos ou mais; não pedimos a data de nascimento.
- **É uma pessoa do clube ligada ao titular:** a tabela `colaborador` ganha `titular_id`. Cupons, limites, favoritos e perfil funcionam sem regra nova.
- **O RH não vê familiares:** o banco esconde as linhas. A tela de familiares diz isso ao funcionário.
- **Nos relatórios, a família conta como uma pessoa:** o uso soma com o do titular, para o mínimo de 10 continuar sendo de funcionários. Familiares ficam fora da adesão e do custo.
- **Funcionário e familiar não veem os cupons um do outro.**
- **Quando o acesso acaba:** se o titular sai da empresa, remove o familiar ou o próprio familiar deixa o clube. A conta e o perfil são apagados na hora.
- **Termos próprios para o familiar**, e versão nova dos termos do funcionário, com novo aceite.

## Alternativas

- **Um login para a família:** não coleta dados novos, mas expõe os cupons de um ao outro e quebra o limite por pessoa.
- **O RH cadastrar os familiares:** daria à empresa dados que ela não precisa ter.
- **Pedir o parentesco:** é mais um dado pessoal e não há como conferir.

## Consequências

- A idade é só declarada.
- O CPF não é conferido com a Receita. Quem inventar um número válido cria outra conta e outro limite de cupons, dentro das 3 vagas.
- Familiar que depois é contratado pela mesma empresa pode ficar com duas contas.
- Depois da saída, os cupons usados e o código do CPF ficam, para o limite valer se a pessoa voltar.
- Consulta nova que conta ou lista funcionários precisa ignorar quem tem `titular_id`.
- O convite real depende do envio de e-mail, ainda desligado.
- Os termos não passaram por revisão jurídica.
