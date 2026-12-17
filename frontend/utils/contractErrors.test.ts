import { test } from 'node:test';
import assert from 'node:assert/strict';
import { friendlyContractMessage } from './contractErrors.ts';

test('maps known codes to Spanish copy', () => {
  assert.match(friendlyContractMessage('invalid_code'), /código/i);
  assert.match(friendlyContractMessage('too_many_attempts'), /intentos/i);
  assert.match(friendlyContractMessage('53400'), /20/);
  assert.match(friendlyContractMessage('22023'), /datos/i);
  assert.equal(friendlyContractMessage('22023'), friendlyContractMessage('23514'));
  assert.match(friendlyContractMessage('P0002'), /no existe|encontr/i);
  assert.match(friendlyContractMessage('network'), /conexión/i);
});

test('unknown codes never leak raw text', () => {
  assert.equal(friendlyContractMessage('XX000'), 'Ocurrió un error. Inténtalo de nuevo.');
  assert.equal(friendlyContractMessage(undefined), 'Ocurrió un error. Inténtalo de nuevo.');
});
