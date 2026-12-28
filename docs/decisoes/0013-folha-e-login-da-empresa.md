# Ligação com a folha e com o login da empresa

Situação: proposta, 28/12/2026

## Contexto

Empresas maiores não querem importar planilhas nem dar mais um login às pessoas. Ainda não há empresa piloto, então não sabemos qual sistema de folha ou de login ela usa.

## Decisão

**Folha.** O sistema da empresa envia a lista; nós não buscamos nada nele.

- `POST /api/folha` recebe um CSV com `email`, `cpf` e `situacao`, com as regras da planilha. Quase todo sistema de folha exporta um arquivo assim.
- A empresa vem só da chave, que o RH cria, troca e desliga. Guardamos o resumo dela, nunca a chave.
- Só sai quem vem como "desligado". Quem não está no arquivo continua, porque um arquivo cortado pela metade tiraria o acesso de muita gente.
- Se a mesma pessoa vem ativa e desligada, vale a ativa: é quem foi recontratado.
- `?conferir=1` mostra o que mudaria, sem gravar.

**Login.** OpenID Connect, o padrão de Microsoft, Google, Okta e outros, com as funções da Better Auth que já usamos. Não há pacote novo.

- Só a equipe liga, depois de conferir que os domínios de e-mail são da empresa.
- O login abre apenas contas que o RH cadastrou, na mesma empresa e com e-mail desses domínios. Não cria pessoa.
- A empresa escolhe se o código por e-mail continua valendo nesses domínios.
- Pedimos só o e-mail e não guardamos nada do que o login responde.
- Antes de sair do site, a pessoa lê que a empresa consegue ver quando ela entrou. Os termos também dizem isso.

## Alternativas

- **Conector para cada folha:** só faz sentido quando soubermos qual é.
- **SCIM, o padrão de cadastro automático:** não prevê CPF, que é como reconhecemos a pessoa.
- **SAML:** ainda usado por empresas grandes, mas exige pacote novo. Fica para quando uma empresa pedir.
- **`@better-auth/sso`:** cobre mais casos, mas é dependência nova e guarda mais dados.

## Consequências

- **Microsoft:** ela avisa que o e-mail do token [não deve servir para autorizar](https://learn.microsoft.com/en-us/entra/identity-platform/optional-claims-reference), porque pode mudar. Aceitamos com três limites: o endereço é o do locatário da empresa, nunca o "common"; o domínio é dela; e recusamos e-mail marcado como não confirmado. A TI deve liberar o aplicativo só para funcionários, sem convidados, e incluir o e-mail no token.
- **Google:** qualquer pessoa cria conta com e-mail de outro domínio, então exigimos o [campo `hd`](https://developers.google.com/identity/openid-connect/openid-connect), que só vem em conta da empresa.
- Quem controla o login da empresa consegue entrar na conta de um funcionário, como já conseguiria pela caixa de e-mail. Por isso o e-mail pessoal fica de fora.
- Bloquear a pessoa só no login da empresa não encerra a sessão aberta aqui. Quem encerra é o desligamento, pelo RH ou pela folha.
- Familiar com e-mail do domínio da empresa entra só por código. Se a empresa exige o login dela, ele precisa de um convite com outro e-mail.
- Quem troca o próprio e-mail por um pessoal volta a entrar por código, mesmo se a empresa exige o login dela.
- Se `ENTRADA_SEGREDO` mudar, a equipe digita de novo o segredo de cada login.
- Na demonstração, a folha funciona e o login da empresa fica desligado.
- Foi testado com um serviço de login fictício. Falta testar com uma conta real da Microsoft e do Google.
