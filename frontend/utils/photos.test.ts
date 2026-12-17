import { test } from 'node:test';
import assert from 'node:assert/strict';
import { photoProblem, photoPath, MAX_PHOTO_BYTES } from './photos.ts';

test('accepts jpeg/png/webp up to 5 MB', () => {
  for (const m of ['image/jpeg', 'image/png', 'image/webp']) {
    assert.equal(photoProblem({ mimeType: m, fileSize: 1000 }, 1), null);
  }
  assert.equal(photoProblem({ mimeType: 'image/jpeg', fileSize: MAX_PHOTO_BYTES }, 1), null);
});

test('names the photo and the reason when rejected', () => {
  assert.match(photoProblem({ mimeType: 'image/gif', fileSize: 10 }, 2)!, /Foto 2.*JPG, PNG o WebP/);
  assert.match(photoProblem({ mimeType: 'image/heic', fileSize: 10 }, 1)!, /Foto 1/);
  assert.match(photoProblem({ mimeType: undefined, fileSize: 10 }, 1)!, /Foto 1/);
  assert.match(photoProblem({ mimeType: 'image/jpeg', fileSize: MAX_PHOTO_BYTES + 1 }, 3)!, /Foto 3.*5 MB/);
});

test('photoPath is {uid}/{publishId}/{n}.{ext}, ASCII, short', () => {
  const p = photoPath('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 1, 'image/png');
  assert.equal(p, '11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222/1.png');
  assert.match(photoPath('u', 'p', 2, 'image/jpeg'), /\/2\.jpg$/);
  assert.match(photoPath('u', 'p', 3, 'image/webp'), /\/3\.webp$/);
  assert.ok(p.length <= 200 && /^[\x20-\x7e]+$/.test(p));
});
