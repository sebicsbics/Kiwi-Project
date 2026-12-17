import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timeAgo } from './dates.ts';

test('relative up to a week, then the date, with the year only when it differs', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  const ago = (ms: number) => timeAgo(new Date(now.getTime() - ms).toISOString(), now);
  const H = 3_600_000;
  assert.equal(ago(-5000), 'Hace unos minutos'); // server clock slightly ahead
  assert.equal(ago(H - 1), 'Hace unos minutos');
  assert.equal(ago(H), 'Hace 1 h');
  assert.equal(ago(24 * H), 'Hace 1 d');
  assert.equal(ago(7 * 24 * H - 1), 'Hace 6 d');
  assert.match(ago(7 * 24 * H), /dic/);
  assert.doesNotMatch(ago(7 * 24 * H), /2026/);
  assert.match(ago(400 * 24 * H), /2025/);
});
