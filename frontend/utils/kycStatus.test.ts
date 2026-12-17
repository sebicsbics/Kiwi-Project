import { test } from 'node:test';
import assert from 'node:assert/strict';
import { effectiveKycStatus } from './kycStatus.ts';

test('profile verified always wins, even without or against the latest submission', () => {
  for (const sub of [undefined, null, 'pending', 'approved', 'rejected'] as const) {
    assert.equal(effectiveKycStatus('verified', sub), 'verified');
  }
});

test('otherwise the latest submission decides', () => {
  assert.equal(effectiveKycStatus('not_submitted', 'pending'), 'pending');
  assert.equal(effectiveKycStatus('not_submitted', 'approved'), 'verified');
  assert.equal(effectiveKycStatus('not_submitted', 'rejected'), 'rejected');
});

test('no submission and not verified means not_submitted', () => {
  assert.equal(effectiveKycStatus('not_submitted', null), 'not_submitted');
  assert.equal(effectiveKycStatus('pending', null), 'not_submitted');
});

test('unknown inputs give null, never a guess', () => {
  assert.equal(effectiveKycStatus('not_submitted', undefined), null); // submission lookup failed
  assert.equal(effectiveKycStatus(null, null), null); // profile status unknown (could be verified)
  assert.equal(effectiveKycStatus(null, 'rejected'), null);
  assert.equal(effectiveKycStatus(null, undefined), null);
});
