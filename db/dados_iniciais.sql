INSERT INTO planos (nome, valor, periodicidade)
VALUES ('HealthClub Mensal', 69.90, 'mensal')
ON CONFLICT (nome) DO NOTHING;
