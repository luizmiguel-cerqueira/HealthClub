import assert from 'node:assert/strict';
import test from 'node:test';
import { mapearSituacaoMp } from './subscribers';

test('autoriza assinante como ativo', () => {
  assert.equal(mapearSituacaoMp('authorized'), 'ativa');
});

test('mapeia pausa e cancelamento', () => {
  assert.equal(mapearSituacaoMp('paused'), 'pausada');
  assert.equal(mapearSituacaoMp('cancelled'), 'cancelada');
});

test('mapeia falhas de pagamento', () => {
  assert.equal(mapearSituacaoMp('failed'), 'falha');
  assert.equal(mapearSituacaoMp('rejected'), 'falha');
  assert.equal(mapearSituacaoMp('expired'), 'falha');
});

test('mantem estado pendente desconhecido', () => {
  assert.equal(mapearSituacaoMp('pending'), 'pendente');
  assert.equal(mapearSituacaoMp('desconhecido'), 'pendente');
});
