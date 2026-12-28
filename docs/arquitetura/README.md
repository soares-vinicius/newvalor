# Nexo: UML e arquitetura

Marcas e empresas dos exemplos são fictícias.

| Diagrama | Responde |
|---|---|
| [Componentes](#componentes) | Que partes existem e quem fala com quem? |
| [Casos de uso](#casos-de-uso) | O que cada pessoa faz no MVP? |
| [Classes](#classes) | Que dados existem e como se ligam? |
| [Estados do cupom](#estados-do-cupom) | O que pode acontecer com um cupom? |
| [Sequência do cupom](#sequência-gerar-e-usar-um-cupom) | Como o cupom é gerado e usado sem duplicar? |
| [Atividades da importação](#atividades-importar-colaboradores) | Como o RH envia a lista? |
| [Sequência do MCP](mcp.md#sequência-de-uma-consulta) | Como um assistente de IA consulta o relatório? |

Leia também o [contrato do servidor MCP](mcp.md), as [decisões técnicas](../decisoes/) e o [esquema do banco](../../banco/esquema.sql).

## Componentes

![Componentes da Nexo](imagens/componentes.svg)

O site e o servidor MCP são entradas do mesmo sistema e chamam as mesmas regras de negócio.

## Casos de uso

![Casos de uso do MVP](imagens/casos-de-uso.svg)

## Classes

```mermaid
classDiagram
  direction TB
  class Empresa {
    +UUID id
    +String nome
    +SituacaoEmpresa situacao
  }
  class Usuario {
    +UUID id
    +String email
    +Papel papel
  }
  class Colaborador {
    +UUID id
    +String email
    -Bytes cpfHmac
    +SituacaoColaborador situacao
    +DateTime termosAceitosEm
    +String termosVersao
    +desligar()
  }
  class RelatorioMensal {
    +Date mes
    +String categoria
    +int pessoas
    +int cuponsUsados
    +int economiaCentavos
  }
  class AdesaoMensal {
    +Date mes
    +int elegiveis
    +int ativos
  }
  class Cupom {
    +UUID id
    +String codigo
    +SituacaoCupom situacao
    +DateTime expiraEm
    +DateTime usadoEm
    +int economiaCentavos
    +int cashbackCentavos
    +DateTime resgatadoEm
    +usar(loja, valorCompra)
  }
  class Oferta {
    +UUID id
    +String titulo
    +String categoria
    +TipoDeOferta tipo
    +int descontoPercent
    +int descontoCentavos
    +int leve
    +int pague
    +String beneficio
    +int cashbackPercent
    +DateTime inicio
    +DateTime fim
    +int limiteTotal
    +int limitePorPessoa
    +SituacaoOferta situacao
    +gerarCupom(colaborador)
  }
  class Loja {
    +UUID id
    +String nome
    +String cidade
    -String codigoHash
  }
  class Marca {
    +UUID id
    +String nome
    +SituacaoMarca situacao
  }
  class PedidoDeLoja {
    +String nome
    +String cidade
    +DateTime criadoEm
  }
  class RegistroAuditoria {
    +DateTime ocorridoEm
    +String ator
    +String acao
    +UUID alvoId
  }
  Empresa "1" *-- "0..*" Colaborador
  Empresa "0..1" -- "0..*" Usuario
  Marca "0..1" -- "0..*" Usuario : Parceiro
  Empresa "1" *-- "0..*" RelatorioMensal
  Empresa "1" *-- "0..*" AdesaoMensal
  Usuario "0..1" -- "0..1" Colaborador
  Colaborador "1" -- "0..*" Cupom
  Colaborador "0..*" -- "0..*" Oferta : favorita
  Colaborador "0..*" -- "0..*" Marca : favorita e pede avisos
  Colaborador "1" -- "0..20" PedidoDeLoja : quer esta loja aqui
  Oferta "1" -- "0..*" Cupom
  Loja "0..1" -- "0..*" Cupom : usado em
  Oferta "0..*" -- "1..*" Loja : vale em
  Marca "1" *-- "0..*" Oferta
  Marca "1" *-- "0..*" Loja
  RegistroAuditoria "0..*" --> "0..1" Empresa
```

`cpfHmac` é o CPF transformado com uma chave que fica fora do banco. `OfertaLoja`, no banco, liga cada oferta às lojas onde ela vale; a cidade da oferta vem daí.

## Perfis

| Perfil | Papel no sistema | Conexão com o banco | O que alcança |
|---|---|---|---|
| Parceiro | `parceiro` | `vantae_parceiro` | Só a própria marca, com as lojas e promoções dela |
| Empresa (RH) | `rh` | `vantae_app` | Pessoas da própria empresa, números agregados e o catálogo |
| Funcionário | `colaborador` | `vantae_app` | Os próprios dados, cupons, favoritos, avisos e pedidos de loja, e o catálogo |
| Familiar | `colaborador`, com `titular_id` | `vantae_app` | O mesmo que o funcionário, menos convidar familiares. O RH não o vê |
| Equipe interna | `admin` | `vantae_admin` | Empresas, marcas, lojas, promoções, quantas pessoas pediram cada loja e acesso da própria equipe |

Os diagramas em imagem são de antes do perfil do Parceiro e ainda não o mostram.

## Estados da promoção

```mermaid
stateDiagram-v2
  direction LR
  [*] --> EmAnalise : Parceiro envia
  EmAnalise --> Publicada : equipe aprova
  EmAnalise --> Devolvida : equipe devolve com motivo
  Devolvida --> EmAnalise : Parceiro corrige
  Publicada --> Pausada : Parceiro pausa
  Pausada --> Publicada : Parceiro retoma
  Publicada --> Encerrada : equipe encerra
  Pausada --> Encerrada : equipe encerra
```

A aprovação pela equipe é uma regra provisória. Só a promoção publicada aparece e gera cupom. Depois de aprovada, o conteúdo não muda, porque há cupons gerados com aquele desconto: para mudar, o Parceiro pausa e cria outra. A equipe também pausa e retoma, e só ela encerra, sem volta. Cupom gerado antes continua valendo. Duas recusas na loja, de pessoas diferentes, em sete dias, tiram a promoção do ar até a equipe conferir; ver a [garantia do cupom](../decisoes/0009-garantia-do-cupom.md).

## Estados do cupom

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Gerado : colaborador gera
  Gerado --> Usado : loja valida
  Gerado --> Vencido : prazo acaba
  Gerado --> Cancelado : pessoa desligada
  Usado --> [*]
  Vencido --> [*]
  Cancelado --> [*]
```

## Sequência: gerar e usar um cupom

```mermaid
sequenceDiagram
  actor C as Colaborador
  participant S as Site
  participant B as Postgres
  actor L as Atendente
  C->>S: Toca em "Gerar cupom"
  S->>B: gerar_cupom(oferta)
  activate B
  B->>B: Trava oferta e pessoa
  alt Já existe cupom em aberto
    B-->>S: Mesmo cupom
  else Dentro dos limites
    B->>B: Cria cupom e auditoria
    B-->>S: Cupom novo
  else Limite atingido ou sem acesso
    B-->>S: Motivo da recusa
  end
  deactivate B
  S-->>C: QR code ou motivo
  C->>L: Mostra o QR code
  L->>S: Código da loja e valor da compra
  S->>B: usar_cupom(código, loja, valor)
  alt Em aberto, no prazo e na loja certa
    B-->>S: Economia em centavos
    S-->>L: Aceito, com o desconto
  else Qualquer outro caso
    B-->>S: Motivo da recusa
    S-->>L: Recusado, com o motivo
  end
```

## Atividades: importar colaboradores

```mermaid
flowchart TD
  I((" ")) --> A[RH envia o CSV]
  A --> V[Sistema valida cada linha]
  V --> P[Mostra a prévia: válidas, com erro e quem saiu]
  P --> D{RH confirma?}
  D -- não --> X[Descarta o arquivo]
  D -- sim --> G[Grava novos e atualiza existentes]
  G --> S{Alguém saiu da lista?}
  S -- não --> R[Registra na auditoria]
  S -- sim --> Q{RH confirma os desligamentos?}
  Q -- não --> R
  Q -- sim --> B[Bloqueia o acesso e cancela cupons em aberto]
  B --> R
  X --> F(((" ")))
  R --> F
```

## Provas

`banco/testar-regras.sh` cria um banco descartável e confere 20 regras, entre elas isolamento por empresa, 20 cliques simultâneos e 20 usos simultâneos do mesmo cupom.

```bash
PGHOST=localhost PGUSER=postgres ./banco/testar-regras.sh
```
