-- Executar após schema.sql, na mesma transação.
DO $$
BEGIN
  IF to_regclass('assinantes') IS NULL THEN RETURN; END IF;
  LOCK TABLE assinantes, fila_integracao, notificacoes_recebidas IN ACCESS EXCLUSIVE MODE;
  INSERT INTO clientes (id_cliente, nome, cpf, data_nascimento, email, telefone,
    data_aceite_termos, versao_termos, data_cadastro, data_atualizacao)
  SELECT id_assinante, nome, cpf, data_nascimento, email, telefone,
    data_aceite_termos, versao_termos, data_cadastro, data_atualizacao FROM assinantes;

  -- Preserva a referência externa enviada ao Mercado Pago antes da migração.
  INSERT INTO assinaturas (id_assinatura, id_cliente, id_plano, id_assinatura_mercado_pago,
    valor_contratado, situacao, data_inicio, data_ativacao, data_cancelamento,
    data_envio_boas_vindas, data_atualizacao)
  SELECT a.id_assinante, a.id_assinante, p.id_plano, a.id_assinatura_mercado_pago,
    p.valor, a.situacao, a.data_cadastro, a.data_ativacao, a.data_cancelamento,
    a.data_envio_boas_vindas, a.data_atualizacao
  FROM assinantes a CROSS JOIN planos p WHERE p.nome = 'HealthClub Mensal';

  UPDATE historico_assinaturas SET motivo = 'Situação registrada na migração'
    WHERE id_assinatura IN (SELECT id_assinante FROM assinantes);
  INSERT INTO numeros_sorte (id_cliente, numero, data_geracao)
    SELECT id_assinante, numero_sorte, coalesce(data_ativacao, data_cadastro)
    FROM assinantes WHERE numero_sorte IS NOT NULL;

  ALTER TABLE fila_integracao DROP CONSTRAINT fila_integracao_id_assinante_fkey;
  ALTER TABLE fila_integracao RENAME COLUMN id_assinante TO id_cliente;
  ALTER TABLE fila_integracao ADD FOREIGN KEY (id_cliente) REFERENCES clientes;
  ALTER TABLE fila_integracao ADD COLUMN destino TEXT NOT NULL DEFAULT 'totalpass';
  ALTER TABLE notificacoes_recebidas ADD COLUMN origem TEXT NOT NULL DEFAULT 'mercado_pago';
  ALTER TABLE notificacoes_recebidas ADD COLUMN id_assinatura BIGINT REFERENCES assinaturas;
  UPDATE notificacoes_recebidas n SET id_assinatura = a.id_assinatura FROM assinaturas a
    WHERE n.tipo_evento = 'subscription_preapproval' AND n.id_recurso_externo = a.id_assinatura_mercado_pago;
  DROP INDEX IF EXISTS notificacoes_tipo_recurso_unico;

  IF (SELECT count(*) FROM assinantes) <> (SELECT count(*) FROM assinaturas)
     OR (SELECT count(numero_sorte) FROM assinantes) <> (SELECT count(*) FROM numeros_sorte) THEN
    RAISE EXCEPTION 'Contagens divergentes na migração';
  END IF;
  IF EXISTS (SELECT 1 FROM assinantes) THEN
    PERFORM setval('clientes_id_cliente_seq', max(id_cliente)) FROM clientes;
    PERFORM setval('assinaturas_id_assinatura_seq', max(id_assinatura)) FROM assinaturas;
  END IF;
  DROP TABLE assinantes;
END $$;
CREATE INDEX IF NOT EXISTS notificacoes_assinatura ON notificacoes_recebidas(id_assinatura);
CREATE INDEX IF NOT EXISTS fila_cliente ON fila_integracao(id_cliente);
