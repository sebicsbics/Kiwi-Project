import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONDITION_LABELS, conditionToEnum, enumToLabel } from './conditions.ts';

test('every UI label maps to its enum value and back', () => {
  const expected = {
    'Nuevo': 'new',
    'Usado - como nuevo': 'like_new',
    'Usado - buen estado': 'good',
    'Usado - aceptable': 'fair',
  };
  assert.deepEqual([...CONDITION_LABELS], Object.keys(expected));
  for (const [label, value] of Object.entries(expected)) {
    assert.equal(conditionToEnum(label), value);
    assert.equal(enumToLabel(value), label);
  }
});

test('unknown values return null', () => {
  assert.equal(conditionToEnum('Roto'), null);
  assert.equal(enumToLabel('poor'), null);
});
