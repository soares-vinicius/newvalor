# Migrações do banco de produção

O banco de produção não é recriado. Quem muda `banco/esquema.sql` escreve aqui um arquivo com a mesma mudança, no mesmo pull request:

- Nome: número em sequência e assunto, como `0001-coluna-do-exemplo.sql`.
- Conteúdo: só o que muda, como `ALTER TABLE … ADD COLUMN …`. Sem `BEGIN` nem `COMMIT`: a publicação roda tudo em uma transação.
- Arquivo já publicado não muda mais. Para corrigir, escreva outro.

`banco/producao.mjs` aplica os arquivos novos a cada publicação. Se `esquema.sql` mudou e não há arquivo novo, a publicação para, e o site continua na versão anterior. Mudar só comentários ou espaços não conta.
