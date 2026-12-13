import assert from 'node:assert/strict';
import test from 'node:test';
import { cpfValido, apenasDigitos } from './cpf';

test('remove formatacao do CPF', () => {
  assert.equal(apenasDigitos('529.982.247-25'), '52998224725');
});

test('aceita CPF valido', () => {
  assert.equal(cpfValido('52998224725'), true);
});

test('rejeita CPF invalido', () => {
  assert.equal(cpfValido('11111111111'), false);
  assert.equal(cpfValido('52998224724'), false);
});
