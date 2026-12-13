import crypto from 'crypto';
import { Request, Router } from 'express';
import { configuracao } from '../config';
import { banco } from '../db';
import { consultarPagamentoAutorizado, consultarAssinatura } from '../services/mercadopago';
import { aplicarSituacao, mapearSituacaoMp } from '../subscribers';

export const rotasNotificacoes = Router();

function assinaturaValida(requisicao: Request, idRecurso: string): boolean {
  const segredo = configuracao.mp.segredoWebhook;
  if (!segredo) return configuracao.ambiente !== 'production'; // em produção, a assinatura é obrigatória
  const cabecalho = String(requisicao.headers['x-signature'] ?? '');
  const partes: Record<string, string> = {};
  for (const parte of cabecalho.split(',')) {
    const [chave, valor] = parte.trim().split('=');
    if (chave && valor) partes[chave] = valor;
  }
  if (!partes.ts || !partes.v1) return false;
  const instante = Number(partes.ts);
  if (!Number.isFinite(instante)) return false;
  const agora = Math.floor(Date.now() / 1000);
  if (Math.abs(agora - instante) > 300) return false;
  const manifesto = `id:${idRecurso.toLowerCase()};request-id:${requisicao.headers['x-request-id'] ?? ''};ts:${partes.ts};`;
  const esperado = crypto.createHmac('sha256', segredo).update(manifesto).digest('hex');
  const assinaturaEsperada = Buffer.from(esperado);
  const assinaturaRecebida = Buffer.from(partes.v1);
  return assinaturaEsperada.length === assinaturaRecebida.length && crypto.timingSafeEqual(assinaturaEsperada, assinaturaRecebida);
}

async function sincronizarAssinatura(idAssinaturaMp: string) {
  const mp = await consultarAssinatura(idAssinaturaMp);
  const resultado = await banco.query(
    'SELECT id_assinatura FROM assinaturas WHERE id_assinatura_mercado_pago = $1 OR (id_assinatura_mercado_pago IS NULL AND id_assinatura::text = $2) LIMIT 1',
    [mp.id, mp.referenciaExterna ?? ''],
  );
  if (!resultado.rows[0]) throw new Error(`Assinatura ${mp.id} sem assinante correspondente`);
  const id = resultado.rows[0].id_assinatura;
  await aplicarSituacao(Number(id), mapearSituacaoMp(mp.situacao));
  return id;
}

rotasNotificacoes.post('/mercadopago', async (requisicao, resposta) => {
  const idRecurso = String(requisicao.query['data.id'] ?? requisicao.body?.data?.id ?? '');
  const tipoEvento = String(requisicao.body?.type ?? requisicao.query.type ?? requisicao.query.topic ?? '');
  if (!idRecurso || !assinaturaValida(requisicao, idRecurso)) return resposta.sendStatus(401);

  const insercao = await banco.query(
    `INSERT INTO notificacoes_recebidas (tipo_evento, id_recurso_externo, dados_recebidos)
     VALUES ($1, $2, $3)
     RETURNING id_notificacao`,
    [tipoEvento, idRecurso, JSON.stringify(requisicao.body ?? {})],
  );
  const idNotificacao = insercao.rows[0].id_notificacao;
  try {
    let idAssinatura: string | null = null;
    if (tipoEvento === 'subscription_preapproval') {
      idAssinatura = await sincronizarAssinatura(idRecurso);
    } else if (['subscription_authorized_payment', 'payment_failed', 'subscription_payment_failed'].includes(tipoEvento)) {
      const pagamento = await consultarPagamentoAutorizado(idRecurso);
      if (!pagamento.idAssinaturaMp) throw new Error('Cobrança sem referência de assinatura');
      const falha = tipoEvento !== 'subscription_authorized_payment';
      if (falha) {
        const resultado = await banco.query(
          'SELECT id_assinatura FROM assinaturas WHERE id_assinatura_mercado_pago = $1',
          [pagamento.idAssinaturaMp],
        );
        if (!resultado.rowCount) throw new Error('Assinatura não encontrada');
        idAssinatura = resultado.rows[0].id_assinatura;
        await aplicarSituacao(Number(idAssinatura), 'falha');
      } else {
        idAssinatura = await sincronizarAssinatura(pagamento.idAssinaturaMp);
      }
      const estados: Record<string, string> = {
        approved: 'aprovado', rejected: 'recusado', refunded: 'estornado', cancelled: 'cancelado',
      };
      const situacao = estados[pagamento.situacao ?? ''] ?? (falha ? 'recusado' : 'pendente');
      await banco.query(
        `INSERT INTO pagamentos (id_assinatura, id_pagamento_mercado_pago, id_cobranca_mercado_pago,
          valor, valor_pago, data_vencimento, situacao, motivo_recusa)
         SELECT id_assinatura, $2, $3, coalesce($4::numeric, valor_contratado),
           CASE WHEN $6 = 'aprovado' THEN $4::numeric END, $5, $6, $7
         FROM assinaturas WHERE id_assinatura = $1
         ON CONFLICT (id_cobranca_mercado_pago) DO UPDATE SET
           id_pagamento_mercado_pago = coalesce(excluded.id_pagamento_mercado_pago, pagamentos.id_pagamento_mercado_pago),
           valor = excluded.valor, valor_pago = coalesce(excluded.valor_pago, pagamentos.valor_pago),
           data_vencimento = coalesce(excluded.data_vencimento, pagamentos.data_vencimento),
           situacao = excluded.situacao, motivo_recusa = excluded.motivo_recusa`,
        [idAssinatura, pagamento.idPagamento, idRecurso, pagamento.valor, pagamento.vencimento,
          situacao, situacao === 'recusado' ? pagamento.detalhe : null],
      );
    }
    await banco.query(
      'UPDATE notificacoes_recebidas SET data_processamento = now(), id_assinatura = $2 WHERE id_notificacao = $1',
      [idNotificacao, idAssinatura],
    );
    resposta.sendStatus(200);
  } catch (erro) {
    await banco.query('UPDATE notificacoes_recebidas SET mensagem_erro = $2 WHERE id_notificacao = $1', [idNotificacao, (erro as Error).message]);
    console.error('Erro no webhook:', (erro as Error).message);
    resposta.sendStatus(500); // o Mercado Pago tenta de novo
  }
});
