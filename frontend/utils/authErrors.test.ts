import { test } from 'node:test';
import assert from 'node:assert/strict';
import { friendlyAuthMessage } from './authErrors.ts';

test('maps known supabase auth codes to Spanish copy', () => {
  assert.equal(friendlyAuthMessage('invalid_credentials'), 'Email o contraseña incorrectos.');
  assert.match(friendlyAuthMessage('email_not_confirmed'), /confirmar/);
  assert.match(friendlyAuthMessage('otp_expired'), /código/);
  assert.match(friendlyAuthMessage('over_email_send_rate_limit'), /Espera/);
  assert.match(friendlyAuthMessage('weak_password'), /contraseña/);
  assert.match(friendlyAuthMessage('user_already_exists'), /ya está registrado/);
  assert.match(friendlyAuthMessage('network'), /conexión/);
});

test('unknown or missing code falls back to a generic message without leaking details', () => {
  const generic = 'Ocurrió un error. Inténtalo de nuevo.';
  assert.equal(friendlyAuthMessage('something_new'), generic);
  assert.equal(friendlyAuthMessage(undefined), generic);
});
