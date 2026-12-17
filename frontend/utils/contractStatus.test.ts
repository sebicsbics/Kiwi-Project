import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTRACT_STATUSES, statusInfo } from './contractStatus.ts';

test('every DB status has Spanish text and a colour class', () => {
  assert.equal(CONTRACT_STATUSES.length, 8);
  for (const s of CONTRACT_STATUSES) {
    const info = statusInfo(s);
    assert.ok(info.text && info.color.startsWith('bg-'), s);
  }
  assert.equal(statusInfo('published').text, 'Publicado');
});

test('unknown status falls back to neutral', () => {
  assert.deepEqual(statusInfo('weird'), { text: 'Desconocido', color: 'bg-gray-400' });
});
