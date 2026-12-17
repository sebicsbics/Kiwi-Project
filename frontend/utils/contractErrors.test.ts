import { test } from 'node:test';
import assert from 'node:assert/strict';
import { friendlyContractMessage, codeFromFunctionResponse, outcomeUnknown } from './contractErrors.ts';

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

test('payment and FSM error codes have Spanish copy', () => {
  assert.match(friendlyContractMessage('simulator_disabled'), /pago simulado/i);
  assert.match(friendlyContractMessage('illegal_transition'), /cambió/i);
  assert.match(friendlyContractMessage('forbidden'), /permiso/i);
  assert.equal(friendlyContractMessage('42501'), friendlyContractMessage('forbidden'));
  assert.equal(friendlyContractMessage('not_found'), friendlyContractMessage('P0002'));
  assert.match(friendlyContractMessage('unauthorized'), /sesión/i);
});

test('edge function responses map to codes from status and JSON error', () => {
  assert.equal(codeFromFunctionResponse(403, 'simulator_disabled'), 'simulator_disabled');
  assert.equal(codeFromFunctionResponse(403, 'forbidden'), 'forbidden');
  assert.equal(codeFromFunctionResponse(403, undefined), 'forbidden');
  assert.equal(codeFromFunctionResponse(409, 'illegal_transition'), 'illegal_transition');
  assert.equal(codeFromFunctionResponse(409, undefined), 'illegal_transition');
  assert.equal(codeFromFunctionResponse(404, 'not_found'), 'not_found');
  assert.equal(codeFromFunctionResponse(401, 'unauthorized'), 'unauthorized');
  assert.equal(codeFromFunctionResponse(500, 'internal_error'), undefined);
  assert.equal(codeFromFunctionResponse(422, 'invalid_amount_or_reference'), undefined);
});

test('outcomeUnknown: only replies that prove nothing happened or that the server already decided are safe', () => {
  for (const code of ['unauthorized', 'forbidden', '42501', 'not_found', 'P0002', 'illegal_transition', 'simulator_disabled', 'reason']) {
    assert.equal(outcomeUnknown(code), false, code);
  }
  for (const code of ['network', undefined, 'XX000', '22023']) assert.equal(outcomeUnknown(code), true, String(code));
});
