import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAccessCode } from './accessCode.ts';

test('normalises case and surrounding whitespace', () => {
  assert.equal(parseAccessCode('  abcdefgh23 \n'), 'ABCDEFGH23');
});

test('rejects wrong length, ambiguous chars (I O 0 1) and non-alphabet input', () => {
  for (const bad of ['', 'ABC', 'ABCDEFGH234', 'ABCDEFGHI2', 'ABCDEFGHO2', 'ABCDEFGH01', 'ABCDE FGH2', 'kiwiapp://product/12', '1234567890']) {
    assert.equal(parseAccessCode(bad), null, bad);
  }
});
