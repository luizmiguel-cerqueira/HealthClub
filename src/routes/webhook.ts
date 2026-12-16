import { WebhookSignatureValidator } from 'mercadopago';
import { notificarPix } from '../cobrancasPix';
import { Request, Router } from 'express';
import { configuracao } from '../config';
import { banco } from '../db';
import { consultarPagamentoAutorizado, consultarAssinatura } from '../services/mercadopago';
import { aplicarSituacao, mapearSituacaoMp } from '../subscribers';

export const rotasNotificacoes = Router();

function assinaturaValida(requisicao: Request, idRecurso: string): boolean {
  const segredo = configuracao.mp.segredoWebhook;
  if (!segredo) return false;
  const assinatura = requisicao.get('x-signature') ?? '';
  const idRequisicao = requisicao.get('x-request-id');
  const instante = /(?:^|,)\s*ts=(\d{10}|\d{13})(?:,|$)/.exec(assinatura)?.[1];
  if (!idRequisicao || !instante) return false;
  // O SDK calcula a tolerância em segundos. O provedor também envia milissegundos.
  const milissegundos = Number(instante) * (instante.length === 10 ? 1000 : 1);
  if (Math.abs(Date.now() - milissegundos) > 300_000) return false;
  try {
    WebhookSignatureValidator.validate({
      xSignature: assinatura, xRequestId: idRequisicao, dataId: idRecurso.toLowerCase(), secret: segredo,
    });
    return true;
  } catch {
    return false;
  }
}

async function sincronizarAssinatura(idAssinaturaMp: string) {
  const mp = await consultarAssinatura(idAssinaturaMp);
  const resultado = await banco.query(
    `SELECT id_assinatura FROM assinaturas a WHERE id_assinatura_mercado_pago = $1
       OR (id_assinatura_mercado_pago IS NULL AND id_assinatura::text = $2
         AND NOT EXISTS (SELECT FROM pagamentos p WHERE p.id_assinatura = a.id_assinatura AND p.referencia_pix IS NOT NULL))
       LIMIT 1`,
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

  const ehOrdem = tipoEvento === 'order' || String(requisicao.body?.action ?? '').startsWith('order.');
  // A notificação só identifica a ordem. O estado autoritativo sempre vem da consulta ao provedor.
  const dados = ehOrdem ? { id: idRecurso, action: requisicao.body?.action } : requisicao.body;
  const insercao = await banco.query(
    `INSERT INTO notificacoes_recebidas (tipo_evento, id_recurso_externo, dados_recebidos)
     VALUES ($1, $2, $3)
     RETURNING id_notificacao`,
    [tipoEvento, idRecurso, JSON.stringify(dados ?? {})],
  );
  const idNotificacao = insercao.rows[0].id_notificacao;
  try {
    let idAssinatura: string | null = null;
    if (ehOrdem) {
      const id = await notificarPix(idRecurso.toUpperCase());
      idAssinatura = id == null ? null : String(id);
    } else if (tipoEvento === 'subscription_preapproval') {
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
