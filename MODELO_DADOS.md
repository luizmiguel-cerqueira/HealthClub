# Modelo de dados do HealthClub

O cadastro é único por CPF. Cada contratação cria uma assinatura com o valor do plano naquele momento. O banco impede duas assinaturas simultaneamente ativas ou pendentes para o mesmo cliente. O plano inicial HealthClub Mensal custa R$ 69,90. A página consulta o preço no banco. O servidor confere o valor anunciado antes de contratar.

```mermaid
erDiagram
    clientes ||--o{ assinaturas : contrata
    planos ||--o{ assinaturas : define
    assinaturas ||--o{ pagamentos : gera
    assinaturas ||--o{ historico_assinaturas : registra
    assinaturas o|--o{ notificacoes_recebidas : identifica
    clientes ||--o{ fila_integracao : solicita
    clientes ||--o{ numeros_sorte : recebe
    campanhas o|--o{ numeros_sorte : agrupa
```

## Operação

- O gatilho registrar_historico grava a situação inicial e as mudanças de situação.
- Cada entrega do Mercado Pago fica em notificacoes_recebidas. O vínculo pode ficar vazio para eventos desconhecidos ou com erro. O identificador da cobrança recorrente evita duplicar mensalidades e é separado do identificador do pagamento. A autorização da assinatura sozinha não cria pagamento.
- A ativação gera um número permanente por cliente, sem campanha. A reativação reutiliza esse número. Os números vinculados a campanhas são únicos dentro de cada campanha. A aplicação ainda não realiza sorteios.
- A entrada e a saída da situação ativa geram tarefas de inclusão e remoção na fila da TotalPass. No modo CSV, a conclusão indica a geração da lista.
- A data do pagamento, a forma de pagamento e a próxima cobrança podem ficar vazias. A aplicação não estima essas informações.

## Instalação

Defina `URL_BANCO` e execute `npm run db:init` para criar ou atualizar as nove tabelas com `db/schema.sql`. O comando preserva os dados existentes. Para habilitar a contratação, execute `npm run db:dados` separadamente. O arquivo `db/dados_iniciais.sql` cadastra o plano HealthClub Mensal de R$ 69,90 sem sobrescrever um plano de mesmo nome.

## Campos

### clientes

| Campo | Tipo | Obrigatório | Referência |
|---|---|---|---|
| id_cliente | BIGSERIAL | Sim | — |
| nome | TEXT | Sim | — |
| cpf | CHAR(11) | Sim | — |
| data_nascimento | DATE | Sim | — |
| email | TEXT | Sim | — |
| telefone | TEXT | Sim | — |
| data_aceite_termos | TIMESTAMPTZ | Sim | — |
| versao_termos | TEXT | Não | — |
| data_cadastro | TIMESTAMPTZ | Sim | — |
| data_atualizacao | TIMESTAMPTZ | Sim | — |
| senha_hash | TEXT | Não | Sal aleatório e resultado da derivação scrypt |
| sessao_hash | TEXT | Não | Hash SHA-256 do identificador de sessão |
| sessao_expira_em | TIMESTAMPTZ | Não | Validade da sessão |

O e-mail de login é único sem distinção de maiúsculas e minúsculas para clientes com senha. Cada login substitui a sessão anterior e o logout remove o hash e o prazo da sessão. O identificador original fica em um cookie HttpOnly no navegador.

### planos

| Campo | Tipo | Obrigatório | Referência |
|---|---|---|---|
| id_plano | BIGSERIAL | Sim | — |
| nome | TEXT | Sim | — |
| descricao | TEXT | Não | — |
| valor | NUMERIC(10,2) | Sim | — |
| periodicidade | TEXT | Sim | — |
| ativo | BOOLEAN | Sim | — |
| data_cadastro | TIMESTAMPTZ | Sim | — |

### assinaturas

| Campo | Tipo | Obrigatório | Referência |
|---|---|---|---|
| id_assinatura | BIGSERIAL | Sim | — |
| id_cliente | BIGINT | Sim | clientes |
| id_plano | BIGINT | Sim | planos |
| id_assinatura_mercado_pago | TEXT | Não | — |
| valor_contratado | NUMERIC(10,2) | Sim | — |
| situacao | TEXT | Sim | — |
| data_inicio | TIMESTAMPTZ | Sim | — |
| data_ativacao | TIMESTAMPTZ | Não | — |
| data_cancelamento | TIMESTAMPTZ | Não | — |
| data_proxima_cobranca | DATE | Não | — |
| data_envio_boas_vindas | TIMESTAMPTZ | Não | — |
| data_atualizacao | TIMESTAMPTZ | Sim | — |

### pagamentos

| Campo | Tipo | Obrigatório | Referência |
|---|---|---|---|
| id_pagamento | BIGSERIAL | Sim | — |
| id_assinatura | BIGINT | Sim | assinaturas |
| id_pagamento_mercado_pago | TEXT | Não | — |
| id_cobranca_mercado_pago | TEXT | Não | — |
| valor | NUMERIC(10,2) | Sim | — |
| valor_pago | NUMERIC(10,2) | Não | — |
| data_vencimento | DATE | Não | — |
| data_pagamento | TIMESTAMPTZ | Não | — |
| situacao | TEXT | Sim | — |
| forma_pagamento | TEXT | Não | — |
| motivo_recusa | TEXT | Não | — |
| referencia_pix | UUID | Não | Referência única e chave de idempotência |
| pix_expira_em | TIMESTAMPTZ | Não | Limite de validade do Pix |
| pix_consultado_em | TIMESTAMPTZ | Não | Última consulta da ordem |
| pix_teste | BOOLEAN | Sim | Isola cobranças de teste do faturamento e dos benefícios |

Para Pix, `id_cobranca_mercado_pago` identifica a ordem e `id_pagamento_mercado_pago` identifica a transação. O QR Code e o Pix Copia e Cola são lidos do Mercado Pago e só são apresentados ao titular enquanto aguarda o pagamento.
| data_cadastro | TIMESTAMPTZ | Sim | — |

### historico_assinaturas

| Campo | Tipo | Obrigatório | Referência |
|---|---|---|---|
| id_historico | BIGSERIAL | Sim | — |
| id_assinatura | BIGINT | Sim | assinaturas |
| situacao_anterior | TEXT | Não | — |
| situacao_nova | TEXT | Sim | — |
| motivo | TEXT | Não | — |
| data_alteracao | TIMESTAMPTZ | Sim | — |

### notificacoes_recebidas

| Campo | Tipo | Obrigatório | Referência |
|---|---|---|---|
| id_notificacao | BIGSERIAL | Sim | — |
| id_assinatura | BIGINT | Não | assinaturas |
| origem | TEXT | Sim | — |
| tipo_evento | TEXT | Sim | — |
| id_recurso_externo | TEXT | Sim | — |
| dados_recebidos | JSONB | Não | — |
| data_recebimento | TIMESTAMPTZ | Sim | — |
| data_processamento | TIMESTAMPTZ | Não | — |
| mensagem_erro | TEXT | Não | — |

### fila_integracao

| Campo | Tipo | Obrigatório | Referência |
|---|---|---|---|
| id_integracao | BIGSERIAL | Sim | — |
| id_cliente | BIGINT | Sim | clientes |
| destino | TEXT | Sim | — |
| acao | TEXT | Sim | — |
| situacao | TEXT | Sim | — |
| tentativas | INT | Sim | — |
| ultimo_erro | TEXT | Não | — |
| data_cadastro | TIMESTAMPTZ | Sim | — |
| data_conclusao | TIMESTAMPTZ | Não | — |

### campanhas

| Campo | Tipo | Obrigatório | Referência |
|---|---|---|---|
| id_campanha | BIGSERIAL | Sim | — |
| nome | TEXT | Sim | — |
| descricao | TEXT | Não | — |
| data_inicio | DATE | Sim | — |
| data_fim | DATE | Sim | — |
| data_sorteio | DATE | Não | — |
| premio | TEXT | Não | — |
| situacao | TEXT | Sim | — |

### numeros_sorte

| Campo | Tipo | Obrigatório | Referência |
|---|---|---|---|
| id_numero_sorte | BIGSERIAL | Sim | — |
| id_cliente | BIGINT | Sim | clientes |
| id_campanha | BIGINT | Não | campanhas |
| numero | INTEGER | Sim | — |
| data_geracao | TIMESTAMPTZ | Sim | — |
| contemplado | BOOLEAN | Sim | — |
