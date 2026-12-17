import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatBOB, parseToCents } from './money.ts';

test('formatBOB shows cents as Bs with two decimals', () => {
  assert.equal(formatBOB(35000), 'Bs 350,00');
  assert.equal(formatBOB(5), 'Bs 0,05');
  assert.equal(formatBOB(1999), 'Bs 19,99');
  assert.equal(formatBOB(425000), 'Bs 4.250,00');
  assert.equal(formatBOB(123456789), 'Bs 1.234.567,89');
});

test('parseToCents accepts dot and comma decimals without float error', () => {
  assert.equal(parseToCents('350'), 35000);
  assert.equal(parseToCents('19.99'), 1999);
  assert.equal(parseToCents('19,99'), 1999);
  assert.equal(parseToCents(' 0.1 '), 10);
  assert.equal(parseToCents('1.15'), 115); // 1.15 * 100 === 114.99999999999999
  assert.equal(parseToCents('0.07'), 7);
});

test('parseToCents rejects invalid input', () => {
  for (const bad of ['', '  ', '-5', '0', '0.00', '1.234', 'abc', '1.2.3', '1,2,3', '12.', '1e3', '1.000,50', '4.250']) {
    assert.equal(parseToCents(bad), null, `"${bad}" must be rejected`);
  }
  assert.equal(parseToCents('99999999999999999999'), null);
});

test('formatBOB and parseToCents roundtrip', () => {
  for (const c of [1, 99, 100, 99999]) assert.equal(parseToCents(formatBOB(c).slice(3)), c);
});
