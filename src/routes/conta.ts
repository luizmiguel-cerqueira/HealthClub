import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { dadosCliente } from '../cliente';
import { configuracao } from '../config';
import { banco } from '../db';
import { conferirSenha, encerrarSessao, lerSessao, novaSessao, protegerSenha } from '../sessao';

export const rotasConta = Router();

const cadastro = dadosCliente.extend({
  senha: z.string().min(12, 'Use pelo menos 12 caracteres na senha.').max(128),
});
const acesso = cadastro.pick({ email: true }).extend({ senha: z.string().min(1).max(128) });
const limitarAcesso = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: { erro: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.' },
});

async function consultarConta(hash: string | null) {
  if (!hash) return { cliente: null };
  const { rows: [registro] } = await banco.query(
    `SELECT c.id_cliente, c.nome, c.email, c.cpf, c.telefone, c.data_nascimento::text AS "dataNascimento",
            n.numero AS "numeroSorte"
       FROM clientes c
       LEFT JOIN numeros_sorte n ON n.id_cliente = c.id_cliente AND n.id_campanha IS NULL
       WHERE c.sessao_hash = $1 AND c.sessao_expira_em > now()`, [hash],
  );
  if (!registro) return { cliente: null };
  const { id_cliente: id, ...cliente } = registro;

  const [contratos, pagamentos] = await Promise.all([
    banco.query(
      `SELECT p.nome AS plano, a.valor_contratado::float8 AS valor, a.situacao,
              (a.data_inicio AT TIME ZONE 'America/Sao_Paulo')::date::text AS "dataInicio",
              a.data_proxima_cobranca::text AS "dataProximaCobranca",
              (pix.id_pagamento IS NOT NULL) AS pix, coalesce(pix.pix_teste, false) AS teste,
              coalesce(pix.situacao = 'aprovado' AND NOT pix.pix_teste AND a.situacao IN ('ativa','pausada')
                AND a.data_proxima_cobranca <= (now() AT TIME ZONE 'America/Sao_Paulo')::date, false) AS "podeRenovar"
         FROM assinaturas a JOIN planos p USING (id_plano)
         LEFT JOIN pagamentos pix ON pix.id_assinatura = a.id_assinatura AND pix.referencia_pix IS NOT NULL
         WHERE a.id_cliente = $1
         ORDER BY (a.situacao IN ('ativa','pendente')) DESC, a.data_inicio DESC, a.id_assinatura DESC LIMIT 1`,
      [id],
    ),
    banco.query(
      `SELECT coalesce(p.valor_pago, p.valor)::float8 AS valor, p.situacao, p.pix_teste AS teste, p.forma_pagamento AS "formaPagamento",
              (p.data_pagamento AT TIME ZONE 'America/Sao_Paulo')::date::text AS "dataPagamento",
              p.data_vencimento::text AS "dataVencimento"
         FROM pagamentos p JOIN assinaturas a USING (id_assinatura)
         WHERE a.id_cliente = $1 ORDER BY p.data_cadastro DESC, p.id_pagamento DESC`, [id],
    ),
  ]);
  return { cliente, assinatura: contratos.rows[0] ?? null, pagamentos: pagamentos.rows };
}

rotasConta.get('/sessao', async (requisicao, resposta) => {
  resposta.json(await consultarConta(lerSessao(requisicao)));
});

rotasConta.post('/cadastro', limitarAcesso, async (requisicao, resposta) => {
  const validacao = cadastro.safeParse(requisicao.body);
  if (!validacao.success) {
    return resposta.status(400).json({ erro: validacao.error.issues[0]?.message ?? 'Confira os dados informados.' });
  }
  const dados = validacao.data;
  const senhaHash = await protegerSenha(dados.senha);
  const sessao = novaSessao();
  // Não assumir a titularidade de cadastros preexistentes pelo CPF ou e-mail.
  const insercao = await banco.query(
    `INSERT INTO clientes (nome, cpf, data_nascimento, email, telefone, data_aceite_termos,
                           versao_termos, senha_hash, sessao_hash, sessao_expira_em)
       SELECT $1, $2, $3, $4, $5, now(), $6, $7, $8, $9
       WHERE NOT EXISTS (SELECT FROM clientes WHERE lower(email) = $4)
       ON CONFLICT DO NOTHING`,
    [dados.nome, dados.cpf, dados.dataNascimento, dados.email, dados.telefone,
      configuracao.versaoTermos, senhaHash, sessao.hash, sessao.validade],
  );
  if (!insercao.rowCount) {
    return resposta.status(409).json({ erro: 'CPF ou e-mail já cadastrado. Entre na sua conta ou procure o atendimento.' });
  }
  const conta = await consultarConta(sessao.hash);
  sessao.enviar(resposta);
  resposta.status(201).json(conta);
});

rotasConta.post('/entrar', limitarAcesso, async (requisicao, resposta) => {
  const falha = { erro: 'E-mail ou senha incorretos.' };
  const validacao = acesso.safeParse(requisicao.body);
  if (!validacao.success) return resposta.status(401).json(falha);
  const { email, senha } = validacao.data;
  const { rows: [registro] } = await banco.query(
    'SELECT id_cliente, senha_hash FROM clientes WHERE lower(email) = $1 AND senha_hash IS NOT NULL', [email],
  );
  if (!await conferirSenha(senha, registro?.senha_hash)) return resposta.status(401).json(falha);

  const sessao = novaSessao();
  const atualizacao = await banco.query(
    `UPDATE clientes SET sessao_hash = $1, sessao_expira_em = $2
       WHERE id_cliente = $3 AND senha_hash = $4`,
    [sessao.hash, sessao.validade, registro.id_cliente, registro.senha_hash],
  );
  if (!atualizacao.rowCount) return resposta.status(401).json(falha);
  const conta = await consultarConta(sessao.hash);
  sessao.enviar(resposta);
  resposta.json(conta);
});

rotasConta.post('/sair', async (requisicao, resposta) => {
  await encerrarSessao(requisicao, resposta);
  resposta.sendStatus(204);
});
