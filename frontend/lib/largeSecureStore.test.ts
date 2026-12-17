import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LargeSecureStore } from './largeSecureStore.ts';

function backends() {
  const secure = new Map<string, string>();
  const plain = new Map<string, string>();
  const store = new LargeSecureStore(
    {
      getItemAsync: async (k) => secure.get(k) ?? null,
      setItemAsync: async (k, v) => void secure.set(k, v),
      deleteItemAsync: async (k) => void secure.delete(k),
    },
    {
      getItem: async (k) => plain.get(k) ?? null,
      setItem: async (k, v) => void plain.set(k, v),
      removeItem: async (k) => void plain.delete(k),
    },
  );
  return { store, secure, plain };
}

test('roundtrips a >2048-byte value with non-ASCII; plaintext never stored', async () => {
  const { store, secure, plain } = backends();
  const value = JSON.stringify({ t: 'ñandú-€-😀'.repeat(300) });
  assert.ok(new TextEncoder().encode(value).length > 2048);
  await store.setItem('sess', value);
  assert.equal(await store.getItem('sess'), value);
  const stored = plain.get('sess')!;
  assert.ok(!stored.includes('ñandú') && !stored.includes('😀'));
  // secure store holds only the key (32 bytes as hex), never the payload
  assert.equal(secure.size, 1);
  assert.match(secure.get('sess')!, /^[0-9a-f]{64}$/);
});

test('uses a fresh key on every write', async () => {
  const { store, secure } = backends();
  await store.setItem('k', 'a');
  const k1 = secure.get('k');
  await store.setItem('k', 'a');
  assert.notEqual(secure.get('k'), k1);
  assert.equal(await store.getItem('k'), 'a');
});

test('missing or unreadable data returns null instead of throwing', async () => {
  const { store, secure, plain } = backends();
  assert.equal(await store.getItem('nope'), null);
  await store.setItem('k', 'hello');
  secure.delete('k'); // key lost
  assert.equal(await store.getItem('k'), null);
  await store.setItem('k', 'hello');
  plain.set('k', 'zz-not-hex');
  assert.equal(await store.getItem('k'), null);
});

test('removeItem clears both backends', async () => {
  const { store, secure, plain } = backends();
  await store.setItem('k', 'v');
  await store.removeItem('k');
  assert.equal(secure.size, 0);
  assert.equal(plain.size, 0);
});
