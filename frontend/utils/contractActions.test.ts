import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contractActions, timelineStates, disputeReasonProblem } from './contractActions.ts';
import { CONTRACT_STATUSES } from './contractStatus.ts';

const NONE = { pay: false, leave: false, ship: false, receive: false, release: false, dispute: false };

test('allowed actions for every status and both roles', () => {
  const expected: Record<string, { seller: Partial<typeof NONE>; buyer: Partial<typeof NONE> }> = {
    published: { seller: {}, buyer: {} },
    joined: { seller: {}, buyer: { pay: true, leave: true } },
    funded: { seller: { ship: true, dispute: true }, buyer: { dispute: true } },
    shipped: { seller: { dispute: true }, buyer: { receive: true, dispute: true } },
    received: { seller: { dispute: true }, buyer: { release: true, dispute: true } },
    completed: { seller: {}, buyer: {} },
    disputed: { seller: {}, buyer: {} },
    refunded: { seller: {}, buyer: {} },
  };
  assert.deepEqual(Object.keys(expected).sort(), [...CONTRACT_STATUSES].sort());
  for (const status of CONTRACT_STATUSES) {
    for (const role of ['seller', 'buyer'] as const) {
      assert.deepEqual(contractActions(role, status), { ...NONE, ...expected[status][role] }, `${role}/${status}`);
    }
  }
});

test('the server forbids buyer release before receipt and seller completion: never offered', () => {
  for (const status of ['funded', 'shipped'] as const) assert.equal(contractActions('buyer', status).release, false);
  for (const status of CONTRACT_STATUSES) assert.equal(contractActions('seller', status).release, false);
});

test('timeline: receipt and release are separate steps', () => {
  const by = (s: (typeof CONTRACT_STATUSES)[number]) => timelineStates(s);
  assert.deepEqual(by('published'), ['completed', 'active', 'pending', 'pending', 'pending']);
  assert.deepEqual(by('joined'), ['completed', 'active', 'pending', 'pending', 'pending']);
  assert.deepEqual(by('funded'), ['completed', 'completed', 'active', 'pending', 'pending']);
  assert.deepEqual(by('shipped'), ['completed', 'completed', 'completed', 'active', 'pending']);
  assert.deepEqual(by('received'), ['completed', 'completed', 'completed', 'completed', 'active']);
  assert.deepEqual(by('completed'), ['completed', 'completed', 'completed', 'completed', 'completed']);
});

test('disputed and refunded have no linear timeline', () => {
  assert.equal(timelineStates('disputed'), null);
  assert.equal(timelineStates('refunded'), null);
});

test('dispute reason: 10..1000 characters after trimming', () => {
  assert.match(disputeReasonProblem('123456789') ?? '', /10/);
  assert.match(disputeReasonProblem('         123456789   ') ?? '', /10/);
  assert.equal(disputeReasonProblem('1234567890'), null);
  assert.equal(disputeReasonProblem('a'.repeat(1000)), null);
  assert.match(disputeReasonProblem('a'.repeat(1001)) ?? '', /1000/);
});
