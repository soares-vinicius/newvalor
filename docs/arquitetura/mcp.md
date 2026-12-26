# Servidor MCP

O MCP (Model Context Protocol) é o padrão que liga assistentes de IA a sistemas. No Vantaê, ele deixa o RH perguntar pela economia da empresa e o colaborador procurar ofertas conversando. No MVP, o servidor só lê.

## Ferramentas

| Ferramenta | Quem usa | Escopo | Entrada | Saída |
|---|---|---|---|---|
| `vantae_buscar_ofertas` | Colaborador e RH | `ofertas:ler` | `categoria?`, `cidade?`, `limite` (1 a 50, padrão 20), `deslocamento` | `ofertas[]`, `total`, `tem_mais`, `proximo_deslocamento?`, `sugestao?` |
| `vantae_consultar_relatorio` | RH | `relatorios:ler` | `mes` (`AAAA-MM`, mês já fechado) | `mes`, `adesao`, `grupos[]`, `economia_total_centavos` |

As duas têm `readOnlyHint: true`, `destructiveHint: false` e `idempotentHint: true`. Essas marcas só orientam o assistente; quem garante a regra é o servidor.

Exemplo de saída de `vantae_consultar_relatorio`, com números fictícios:

```json
{
  "mes": "2026-11",
  "adesao": { "elegiveis": 120, "ativos": 63 },
  "grupos": [
    { "categoria": "mercado", "pessoas": 42, "cupons_usados": 97, "economia_centavos": 184300 },
    { "categoria": "demais", "pessoas": 13, "cupons_usados": 15, "economia_centavos": 32150 }
  ],
  "economia_total_centavos": 216450
}
```

### Erros que o assistente consegue resolver

| Situação | Resposta |
|---|---|
| Mês ainda aberto ou inexistente | Resultado com `isError: true` e o último mês disponível |
| Nenhuma oferta encontrada | Lista vazia e sugestão de tirar um filtro |
| Papel sem permissão | HTTP 403 com `insufficient_scope` |
| Token ausente, vencido ou de outro serviço | HTTP 401 com o endereço de autorização |

## Fora do servidor

- Lista de colaboradores, e-mail, CPF e cupons de qualquer pessoa.
- Gerar ou validar cupom, desligar pessoa, publicar oferta.
- Filtro livre no relatório. Cruzar filtros permitiria descobrir o gasto de uma pessoa.

## Sequência de uma consulta

```mermaid
sequenceDiagram
  actor R as RH
  participant A as Assistente de IA
  participant O as Autorização
  participant M as Servidor MCP
  participant B as Postgres
  R->>A: "Quanto economizamos em novembro?"
  A->>M: tools/call sem token
  M-->>A: 401 e endereço da autorização
  A->>O: Pede acesso a relatorios:ler
  O->>R: Código por e-mail e consentimento
  R-->>O: Autoriza
  O-->>A: Token válido só para este servidor
  A->>M: vantae_consultar_relatorio(2026-11)
  M->>M: Confere token, escopo e papel
  M->>B: Lê com o contexto da empresa do token
  B-->>M: Só grupos com 10 pessoas ou mais
  M->>B: Registra a consulta na auditoria
  M-->>A: Resultado estruturado
  A-->>R: Resposta em português
```

## Regras de implementação

- Revisão [2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/changelog) da especificação: sem sessão, cada requisição se basta. Combina com funções na Vercel.
- Transporte [Streamable HTTP](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http) em `POST /mcp`. O servidor confere o cabeçalho `Origin`.
- [Autorização](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization): publica os metadados do recurso protegido e só aceita token emitido para este servidor. Não repassa token a ninguém.
- `empresa_id` e papel vêm do token. Nunca são parâmetro de ferramenta, porque o assistente poderia trocá-los.
- A pessoa precisa estar ativa em cada chamada. Token válido de quem foi desligado é recusado.
- Texto de oferta é dado, não instrução. Ele é escrito pelo Parceiro, aprovado pela equipe interna e devolvido em campo próprio.
- O funcionário só pode autorizar `ofertas:ler`. O RH pode autorizar os dois escopos.
- O acesso vale 1 hora e não se renova sozinho.
- Biblioteca: `@modelcontextprotocol/server`, versão 2.

## Critérios de aceite

1. Sem token, a chamada recebe 401 com o endereço de autorização.
2. Token de colaborador em `vantae_consultar_relatorio` recebe 403.
3. RH da empresa A nunca recebe número da empresa B, mesmo pedindo pelo nome.
4. Nenhuma resposta contém e-mail, CPF ou código de cupom.
5. O número do assistente é igual ao do painel do RH no mesmo mês.
6. Cada consulta fica no registro de auditoria.
