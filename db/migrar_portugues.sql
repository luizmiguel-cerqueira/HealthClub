-- Executar junto com schema.sql na mesma transação.
DO $$
BEGIN
  IF to_regclass('public.subscribers') IS NULL THEN RETURN; END IF;
  ALTER TABLE subscribers RENAME TO assinantes;
  ALTER TABLE assinantes RENAME COLUMN id TO id_assinante;
  ALTER TABLE assinantes RENAME COLUMN nascimento TO data_nascimento;
  ALTER TABLE assinantes RENAME COLUMN status TO situacao;
  ALTER TABLE assinantes RENAME COLUMN mp_preapproval_id TO id_assinatura_mercado_pago;
  ALTER TABLE assinantes RENAME COLUMN lucky_number TO numero_sorte;
  ALTER TABLE assinantes RENAME COLUMN terms_accepted_at TO data_aceite_termos;
  ALTER TABLE assinantes RENAME COLUMN terms_version TO versao_termos;
  ALTER TABLE assinantes RENAME COLUMN welcomed_at TO data_envio_boas_vindas;
  ALTER TABLE assinantes RENAME COLUMN activated_at TO data_ativacao;
  ALTER TABLE assinantes RENAME COLUMN cancelled_at TO data_cancelamento;
  ALTER TABLE assinantes RENAME COLUMN created_at TO data_cadastro;
  ALTER TABLE assinantes RENAME COLUMN updated_at TO data_atualizacao;
  ALTER SEQUENCE subscribers_id_seq RENAME TO assinantes_id_assinante_seq;
  ALTER TABLE assinantes RENAME CONSTRAINT subscribers_pkey TO assinantes_pkey;
  ALTER TABLE assinantes RENAME CONSTRAINT subscribers_cpf_key TO assinantes_cpf_key;
  ALTER TABLE assinantes RENAME CONSTRAINT subscribers_mp_preapproval_id_key TO assinantes_id_assinatura_mercado_pago_key;
  ALTER TABLE assinantes RENAME CONSTRAINT subscribers_lucky_number_key TO assinantes_numero_sorte_key;
  ALTER TABLE assinantes DROP CONSTRAINT subscribers_status_check;
  UPDATE assinantes SET situacao = CASE situacao WHEN 'pending' THEN 'pendente' WHEN 'active' THEN 'ativa' WHEN 'paused' THEN 'pausada' WHEN 'cancelled' THEN 'cancelada' WHEN 'failed' THEN 'falha' END;
  ALTER TABLE assinantes ALTER COLUMN situacao SET DEFAULT 'pendente';
  ALTER TABLE assinantes ADD CHECK (situacao IN ('pendente','ativa','pausada','cancelada','falha'));
  ALTER TABLE webhook_events RENAME TO notificacoes_recebidas;
  ALTER TABLE notificacoes_recebidas RENAME COLUMN id TO id_notificacao;
  ALTER TABLE notificacoes_recebidas RENAME COLUMN topic TO tipo_evento;
  ALTER TABLE notificacoes_recebidas RENAME COLUMN resource_id TO id_recurso_externo;
  ALTER TABLE notificacoes_recebidas RENAME COLUMN payload TO dados_recebidos;
  ALTER TABLE notificacoes_recebidas RENAME COLUMN received_at TO data_recebimento;
  ALTER TABLE notificacoes_recebidas RENAME COLUMN processed_at TO data_processamento;
  ALTER TABLE notificacoes_recebidas RENAME COLUMN error TO mensagem_erro;
  ALTER SEQUENCE webhook_events_id_seq RENAME TO notificacoes_recebidas_id_notificacao_seq;
  ALTER TABLE notificacoes_recebidas RENAME CONSTRAINT webhook_events_pkey TO notificacoes_recebidas_pkey;
  ALTER TABLE sync_queue RENAME TO fila_integracao;
  ALTER TABLE fila_integracao RENAME COLUMN id TO id_integracao;
  ALTER TABLE fila_integracao RENAME COLUMN subscriber_id TO id_assinante;
  ALTER TABLE fila_integracao RENAME COLUMN action TO acao;
  ALTER TABLE fila_integracao RENAME COLUMN status TO situacao;
  ALTER TABLE fila_integracao RENAME COLUMN attempts TO tentativas;
  ALTER TABLE fila_integracao RENAME COLUMN last_error TO ultimo_erro;
  ALTER TABLE fila_integracao RENAME COLUMN created_at TO data_cadastro;
  ALTER TABLE fila_integracao RENAME COLUMN done_at TO data_conclusao;
  ALTER SEQUENCE sync_queue_id_seq RENAME TO fila_integracao_id_integracao_seq;
  ALTER TABLE fila_integracao RENAME CONSTRAINT sync_queue_pkey TO fila_integracao_pkey;
  ALTER TABLE fila_integracao RENAME CONSTRAINT sync_queue_subscriber_id_fkey TO fila_integracao_id_assinante_fkey;
  ALTER TABLE fila_integracao DROP CONSTRAINT sync_queue_action_check;
  UPDATE fila_integracao SET acao = CASE acao WHEN 'add' THEN 'incluir' WHEN 'remove' THEN 'remover' END;
  ALTER TABLE fila_integracao ADD CHECK (acao IN ('incluir','remover'));
  ALTER TABLE fila_integracao DROP CONSTRAINT sync_queue_status_check;
  UPDATE fila_integracao SET situacao = CASE situacao WHEN 'pending' THEN 'pendente' WHEN 'done' THEN 'concluida' WHEN 'failed' THEN 'falha' END;
  ALTER TABLE fila_integracao ALTER COLUMN situacao SET DEFAULT 'pendente';
  ALTER TABLE fila_integracao ADD CHECK (situacao IN ('pendente','concluida','falha'));
  ALTER SEQUENCE lucky_number_seq RENAME TO sequencia_numero_sorte;
  DROP INDEX IF EXISTS sync_queue_pending;
  ALTER INDEX IF EXISTS webhook_events_topic_resource_unique RENAME TO notificacoes_tipo_recurso_unico;
  ALTER INDEX IF EXISTS webhook_events_pending RENAME TO notificacoes_pendentes;
  ALTER INDEX IF EXISTS subscribers_status RENAME TO assinantes_situacao;
  ALTER INDEX IF EXISTS subscribers_mp_preapproval RENAME TO assinantes_mercado_pago;
END $$;

-- O PostgreSQL 18+ dá nomes às restrições NOT NULL. Alinhe os nomes
-- herdados aos que o PostgreSQL gera em uma instalação nova.
DO $$
DECLARE
  restricao record;
BEGIN
  FOR restricao IN
    SELECT t.relname AS tabela, c.conname AS antigo,
           t.relname || '_' || a.attname || '_not_null' AS novo
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = c.conkey[1]
    WHERE c.connamespace = 'public'::regnamespace AND c.contype = 'n'
      AND t.relname IN ('assinantes', 'fila_integracao', 'notificacoes_recebidas')
      AND c.conname ~ '^(subscribers|sync_queue|webhook_events)_.*_not_null$'
  LOOP
    EXECUTE format('ALTER TABLE public.%I RENAME CONSTRAINT %I TO %I',
                   restricao.tabela, restricao.antigo, restricao.novo);
  END LOOP;
END $$;
