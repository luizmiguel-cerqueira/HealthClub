import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { join } from 'path';
import { configuracao } from './config';
import { rotasAssinatura } from './routes/subscribe';
import { rotasNotificacoes } from './routes/webhook';
import { processarFila } from './services/totalpass';
import { banco } from './db';

const aplicacao = express();
aplicacao.set('trust proxy', 1);
aplicacao.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://sdk.mercadopago.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ['https://fonts.gstatic.com'],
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
aplicacao.get('/api/config', (_requisicao, resposta) => resposta.json({ chavePublicaMp: configuracao.mp.chavePublica }));
aplicacao.use('/api/subscribe', rateLimit({ windowMs: 15 * 60 * 1000, limit: 15 }), rotasAssinatura);
aplicacao.use('/api/webhooks', rotasNotificacoes);
aplicacao.use(express.static(join(__dirname, '..', 'public')));

aplicacao.use((erro: Error, _requisicao: express.Request, resposta: express.Response, _proximo: express.NextFunction) => {
  console.error(erro);
  resposta.status(500).json({ erro: 'Erro interno. Tente novamente em instantes.' });
});

aplicacao.listen(configuracao.porta, () => {
  console.log(`HealthClub rodando em ${configuracao.urlAplicacao} (porta ${configuracao.porta})`);
  setInterval(() => processarFila().catch((erro) => console.error('Fila TotalPass:', erro.message)), 60_000);
});
