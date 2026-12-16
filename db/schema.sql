CREATE TABLE IF NOT EXISTS clientes (
  id_cliente BIGSERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  cpf CHAR(11) NOT NULL UNIQUE,
  data_nascimento DATE NOT NULL,
  email TEXT NOT NULL,
  telefone TEXT NOT NULL,
  data_aceite_termos TIMESTAMPTZ NOT NULL,
  versao_termos TEXT,
  data_cadastro TIMESTAMPTZ NOT NULL DEFAULT now(),
  data_atualizacao TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Um novo acesso substitui a sessão anterior. Clientes antigos podem não ter senha.
ALTER TABLE clientes
  ADD COLUMN IF NOT EXISTS senha_hash TEXT,
  ADD COLUMN IF NOT EXISTS sessao_hash TEXT,
  ADD COLUMN IF NOT EXISTS sessao_expira_em TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS clientes_email_login ON clientes (lower(email)) WHERE senha_hash IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS clientes_sessao ON clientes (sessao_hash) WHERE sessao_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS planos (
  id_plano BIGSERIAL PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  descricao TEXT,
  valor NUMERIC(10,2) NOT NULL CHECK (valor >= 0),
  periodicidade TEXT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT true,
  data_cadastro TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS assinaturas (
  id_assinatura BIGSERIAL PRIMARY KEY,
  id_cliente BIGINT NOT NULL REFERENCES clientes,
  id_plano BIGINT NOT NULL REFERENCES planos,
  id_assinatura_mercado_pago TEXT UNIQUE,
  valor_contratado NUMERIC(10,2) NOT NULL CHECK (valor_contratado >= 0),
  situacao TEXT NOT NULL DEFAULT 'pendente'
    CHECK (situacao IN ('pendente','ativa','pausada','cancelada','falha')),
  data_inicio TIMESTAMPTZ NOT NULL DEFAULT now(),
  data_ativacao TIMESTAMPTZ,
  data_cancelamento TIMESTAMPTZ,
  data_proxima_cobranca DATE,
  data_envio_boas_vindas TIMESTAMPTZ,
  data_atualizacao TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS assinaturas_cliente ON assinaturas(id_cliente);
CREATE UNIQUE INDEX IF NOT EXISTS assinatura_em_andamento ON assinaturas(id_cliente)
  WHERE situacao IN ('ativa','pendente');

CREATE TABLE IF NOT EXISTS pagamentos (
  id_pagamento BIGSERIAL PRIMARY KEY,
  id_assinatura BIGINT NOT NULL REFERENCES assinaturas,
  id_pagamento_mercado_pago TEXT UNIQUE,
  id_cobranca_mercado_pago TEXT UNIQUE,
  valor NUMERIC(10,2) NOT NULL CHECK (valor >= 0),
  valor_pago NUMERIC(10,2) CHECK (valor_pago >= 0),
  data_vencimento DATE,
  data_pagamento TIMESTAMPTZ,
  situacao TEXT NOT NULL DEFAULT 'pendente'
    CHECK (situacao IN ('pendente','aprovado','recusado','estornado','cancelado','vencido')),
  forma_pagamento TEXT,
  motivo_recusa TEXT,
  data_cadastro TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pagamentos_assinatura ON pagamentos(id_assinatura, data_vencimento);

-- Uma tentativa de Pix tem uma única referência, mantida nas repetições do pedido.
ALTER TABLE pagamentos
  ADD COLUMN IF NOT EXISTS referencia_pix UUID,
  ADD COLUMN IF NOT EXISTS pix_expira_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pix_consultado_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pix_teste BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS pagamentos_referencia_pix ON pagamentos(referencia_pix) WHERE referencia_pix IS NOT NULL;
CREATE INDEX IF NOT EXISTS pagamentos_pix_pendentes ON pagamentos(pix_consultado_em NULLS FIRST)
  WHERE referencia_pix IS NOT NULL AND situacao = 'pendente';

CREATE TABLE IF NOT EXISTS historico_assinaturas (
  id_historico BIGSERIAL PRIMARY KEY,
  id_assinatura BIGINT NOT NULL REFERENCES assinaturas,
  situacao_anterior TEXT,
  situacao_nova TEXT NOT NULL,
  motivo TEXT,
  data_alteracao TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS historico_por_assinatura ON historico_assinaturas(id_assinatura, data_alteracao);

CREATE OR REPLACE FUNCTION registrar_situacao() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' OR OLD.situacao IS DISTINCT FROM NEW.situacao THEN
    INSERT INTO historico_assinaturas (id_assinatura, situacao_anterior, situacao_nova)
    VALUES (NEW.id_assinatura, OLD.situacao, NEW.situacao);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS registrar_historico ON assinaturas;
CREATE TRIGGER registrar_historico AFTER INSERT OR UPDATE OF situacao ON assinaturas
  FOR EACH ROW EXECUTE FUNCTION registrar_situacao();

CREATE TABLE IF NOT EXISTS notificacoes_recebidas (
  id_notificacao BIGSERIAL PRIMARY KEY,
  id_assinatura BIGINT REFERENCES assinaturas,
  origem TEXT NOT NULL DEFAULT 'mercado_pago',
  tipo_evento TEXT NOT NULL,
  id_recurso_externo TEXT NOT NULL,
  dados_recebidos JSONB,
  data_recebimento TIMESTAMPTZ NOT NULL DEFAULT now(),
  data_processamento TIMESTAMPTZ,
  mensagem_erro TEXT
);
CREATE INDEX IF NOT EXISTS notificacoes_pendentes ON notificacoes_recebidas(data_recebimento)
  WHERE data_processamento IS NULL;
CREATE INDEX IF NOT EXISTS notificacoes_assinatura ON notificacoes_recebidas(id_assinatura);

CREATE TABLE IF NOT EXISTS fila_integracao (
  id_integracao BIGSERIAL PRIMARY KEY,
  id_cliente BIGINT NOT NULL REFERENCES clientes,
  destino TEXT NOT NULL DEFAULT 'totalpass',
  acao TEXT NOT NULL CHECK (acao IN ('incluir','remover')),
  situacao TEXT NOT NULL DEFAULT 'pendente' CHECK (situacao IN ('pendente','concluida','falha')),
  tentativas INT NOT NULL DEFAULT 0,
  ultimo_erro TEXT,
  data_cadastro TIMESTAMPTZ NOT NULL DEFAULT now(),
  data_conclusao TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS integracoes_pendentes ON fila_integracao(situacao) WHERE situacao = 'pendente';
CREATE INDEX IF NOT EXISTS fila_cliente ON fila_integracao(id_cliente);

CREATE TABLE IF NOT EXISTS campanhas (
  id_campanha BIGSERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  descricao TEXT,
  data_inicio DATE NOT NULL,
  data_fim DATE NOT NULL CHECK (data_fim >= data_inicio),
  data_sorteio DATE,
  premio TEXT,
  situacao TEXT NOT NULL DEFAULT 'planejada'
);
CREATE SEQUENCE IF NOT EXISTS sequencia_numero_sorte START 1;
CREATE TABLE IF NOT EXISTS numeros_sorte (
  id_numero_sorte BIGSERIAL PRIMARY KEY,
  id_cliente BIGINT NOT NULL REFERENCES clientes,
  id_campanha BIGINT REFERENCES campanhas,
  numero INTEGER NOT NULL DEFAULT nextval('sequencia_numero_sorte') CHECK (numero > 0),
  data_geracao TIMESTAMPTZ NOT NULL DEFAULT now(),
  contemplado BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (id_campanha, numero)
);
CREATE UNIQUE INDEX IF NOT EXISTS numero_permanente_cliente ON numeros_sorte(id_cliente) WHERE id_campanha IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS numero_permanente_unico ON numeros_sorte(numero) WHERE id_campanha IS NULL;
