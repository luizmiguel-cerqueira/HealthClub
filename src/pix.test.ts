import test from 'node:test';
import assert from 'node:assert/strict';
import { ErroMercadoPago, interpretarOrdemPix } from './services/pix';
import { apresentarPix } from './routes/pix';

// Contrato da resposta de Orders. Estes testes não chamam a API nem gravam no banco.
const transacao = {
  id: 'PAY01', amount: '69.90', status: 'processed', status_detail: 'accredited',
  paid_amount: '69.90', payment_method: { id: 'pix', type: 'bank_transfer' },
};
const ordem = {
  id: 'ORD01', type: 'online', currency: 'BRL', external_reference: 'referencia',
  total_amount: '69.90', total_paid_amount: '69.90', status: 'processed', status_detail: 'accredited',
  transactions: { payments: [transacao] },
};

test('confere a ordem, a transação Pix e o total creditado', () => {
  assert.equal(interpretarOrdemPix(ordem).situacao, 'aprovado');
  for (const divergente of [
    { ...ordem, currency: 'ARS' },
    { ...ordem, total_paid_amount: '69.89' },
    { ...ordem, transactions: { payments: [{ ...transacao, paid_amount: '0.00' }] } },
    { ...ordem, transactions: { payments: [{ ...transacao, amount: '1.00' }] } },
    { ...ordem, transactions: { payments: [{ ...transacao, payment_method: { id: 'visa', type: 'credit_card' } }] } },
  ]) assert.throws(() => interpretarOrdemPix(divergente), ErroMercadoPago);
});

test('não libera Pix em processamento e identifica estorno', () => {
  assert.equal(interpretarOrdemPix({ ...ordem, status: 'processing' }).situacao, 'pendente');
  const processando = { ...transacao, status: 'processing', status_detail: 'in_process' };
  assert.equal(interpretarOrdemPix({ ...ordem, transactions: { payments: [processando] } }).situacao, 'pendente');
  assert.equal(interpretarOrdemPix({ ...ordem, status: 'refunded' }).situacao, 'estornado');
});

test('mostra o código apenas durante a espera e gera um PNG se não houver imagem', async () => {
  const espera = {
    ...transacao, status: 'action_required', status_detail: 'waiting_transfer', paid_amount: undefined,
    payment_method: { ...transacao.payment_method, qr_code: 'healthclub' },
  };
  const pendente = {
    ...ordem, status: 'action_required', status_detail: 'waiting_transfer', total_paid_amount: undefined,
    transactions: { payments: [espera] },
  };
  const dados = interpretarOrdemPix(pendente);
  assert.equal(dados.situacao, 'pendente');
  assert.equal(dados.codigo, 'healthclub');
  const exibicao = await apresentarPix({ situacao: dados.situacao, valor: 69.9, codigo: dados.codigo,
    imagem: undefined, expiraEm: null, numeroSorte: undefined, teste: true });
  assert.equal(Buffer.from(exibicao?.imagem ?? '', 'base64').toString('ascii', 1, 4), 'PNG');

  const expirada = interpretarOrdemPix({ ...pendente,
    transactions: { payments: [{ ...espera, date_of_expiration: '2000-01-01T00:00:00Z' }] },
  });
  assert.equal(expirada.situacao, 'vencido');
  assert.equal(expirada.codigo, undefined);
  assert.equal(expirada.imagem, undefined);
});
