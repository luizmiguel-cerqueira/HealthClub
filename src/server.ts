import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { join } from 'path';
import { configuracao } from './config';
import { rotasAssinatura } from './routes/subscribe';
import { rotasNotificacoes } from './routes/webhook';
import { processarFila } from './services/totalpass';
import { banco } from './db';
import { rotasAdmin } from './routes/admin';
import { rotasConta } from './routes/conta';
import { rotasPix } from './routes/pix';
import { atualizarCiclosPix, consultarPendenciasPix } from './cobrancasPix';

export const aplicacao = express();
if (configuracao.ambiente === 'production') aplicacao.set('trust proxy', 1);
aplicacao.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        upgradeInsecureRequests: configuracao.ambiente === 'production' ? [] : null,
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://sdk.mercadopago.com'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'", 'https://api.mercadopago.com'],
        frameSrc: ['https://*.mercadopago.com'],
      },
    },
  }),
);
aplicacao.use(express.json({ limit: '50kb' }));

aplicacao.get('/health', async (_requisicao, resposta) => {
  try {
    const [fila, notificacoes] = await Promise.all([
      banco.query(`SELECT
        COUNT(*) FILTER (WHERE situacao = 'pendente') AS pendente,
        COUNT(*) FILTER (WHERE situacao = 'falha') AS falha
        FROM fila_integracao`),
      banco.query(`SELECT
        COUNT(*) FILTER (WHERE data_processamento IS NULL) AS pendente,
        COUNT(*) FILTER (WHERE mensagem_erro IS NOT NULL) AS falha
        FROM notificacoes_recebidas`),
    ]);
    resposta.json({
      ok: true,
      fila: {
        pendente: Number(fila.rows[0].pendente),
        falha: Number(fila.rows[0].falha),
      },
      notificacoes: {
        pendente: Number(notificacoes.rows[0].pendente),
        falha: Number(notificacoes.rows[0].falha),
      },
    });
  } catch {
    resposta.status(503).json({ ok: false, banco: 'indisponivel' });
  }
});
aplicacao.use('/api', (requisicao, resposta, proximo) => {
  resposta.set('Cache-Control', 'no-store');
  if (requisicao.method === 'POST' && !requisicao.path.startsWith('/webhooks/')) {
    const origem = requisicao.get('sec-fetch-site');
    if (origem && origem !== 'same-origin' && origem !== 'none') {
      return resposta.status(403).json({ erro: 'Acesse pelo site do HealthClub.' });
    }
    if (!requisicao.is('application/json')) return resposta.status(415).json({ erro: 'Envie os dados em JSON.' });
  }
  proximo();
});

const pixHabilitado = Boolean(configuracao.mp.tokenAcesso
  && (configuracao.mp.pixTeste || configuracao.mp.segredoWebhook));
const cartaoHabilitado = pixHabilitado && Boolean(configuracao.mp.chavePublica);

aplicacao.get('/api/config', async (_requisicao, resposta) => {
  const { rows } = await banco.query(
    "SELECT nome, valor::float8 AS valor FROM planos WHERE nome = 'HealthClub Mensal' AND periodicidade = 'mensal' AND ativo",
  );
  resposta.json({
    plano: rows[0] ?? null,
    chavePublicaMp: cartaoHabilitado ? configuracao.mp.chavePublica : '',
    pixHabilitado,
    pixTeste: configuracao.mp.pixTeste,
  });
});
aplicacao.use('/api/conta', rotasConta);
aplicacao.use('/api/admin', rotasAdmin);
if (pixHabilitado) aplicacao.use('/api/pix', rotasPix);
if (cartaoHabilitado) {
  aplicacao.use('/api/subscribe', rateLimit({ windowMs: 15 * 60 * 1000, limit: 15,
    message: { erro: 'Muitas tentativas de pagamento. Tente novamente mais tarde.' } }), rotasAssinatura);
}
if (configuracao.mp.tokenAcesso && configuracao.mp.segredoWebhook) {
  aplicacao.use('/api/webhooks', rotasNotificacoes);
}
aplicacao.use(['/api/subscribe', '/api/webhooks', '/api/pix'], (_requisicao, resposta) => {
  resposta.status(503).json({ erro: 'Este recurso de pagamento está indisponível.' });
});
aplicacao.use(express.static(join(__dirname, '..', 'public')));

aplicacao.use((erro: Error & { status?: number; code?: string }, _requisicao: express.Request,
  resposta: express.Response, _proximo: express.NextFunction) => {
  if (erro.status === 400 || erro.status === 413) {
    return resposta.status(erro.status).json({ erro: 'Confira o formato e o tamanho dos dados.' });
  }
  console.error('Erro na requisição', erro.code ?? erro.name);
  resposta.status(500).json({ erro: 'Erro interno. Tente novamente em instantes.' });
});

if (require.main === module) {
  const endereco = configuracao.ambiente === 'production' ? '0.0.0.0' : '127.0.0.1';
  aplicacao.listen(configuracao.porta, endereco, () => {
    console.log(`HealthClub rodando em ${configuracao.urlAplicacao} (porta ${configuracao.porta})`);
    const atualizar = () => {
      atualizarCiclosPix().then(processarFila).catch(() => console.error('Falha na atualização de benefícios.'));
      if (pixHabilitado) consultarPendenciasPix().catch(() => console.error('Falha na consulta de Pix pendentes.'));
    };
    atualizar();
    setInterval(atualizar, 60_000);
  });
}
