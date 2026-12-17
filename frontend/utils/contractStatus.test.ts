import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTRACT_STATUSES, custodyCents, statusInfo } from './contractStatus.ts';

test('every DB status has Spanish text and a tone', () => {
  assert.equal(CONTRACT_STATUSES.length, 8);
  for (const s of CONTRACT_STATUSES) {
    const info = statusInfo(s);
    assert.ok(info.text !== 'Desconocido' && info.tone, s);
  }
  assert.equal(statusInfo('published').text, 'Publicado');
});

test('unknown status falls back to neutral', () => {
  assert.deepEqual(statusInfo('weird'), { text: 'Desconocido', tone: 'neutral' });
});

test('custody counts only money paid and not yet released or refunded', () => {
  assert.equal(custodyCents([]), 0);
  // one contract per status, each with its own power of ten, so the sum shows exactly which ones counted
  const all = CONTRACT_STATUSES.map((status, i) => ({ status, price_cents: 10 ** i }));
  assert.equal(custodyCents(all), 1011100); // funded, shipped, received, disputed
});
